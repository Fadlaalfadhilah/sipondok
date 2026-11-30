import { Router, type Request, type Response } from 'express';
import {
  buildSyntheticSipondokEmail,
  createServerAdminClient,
  createServerAnonClient,
  extractSupabaseHost,
  getServerSupabaseEnv,
  REQUIRED_SUPABASE_TABLES,
} from '../lib/supabaseServer.ts';

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export async function getSupabaseConnectionStatus() {
  const env = getServerSupabaseEnv();
  const baseConfig = {
    supabaseHost: extractSupabaseHost(env.url),
    hasAnonKey: Boolean(env.anonKey),
    hasServiceRoleKey: env.hasServiceRoleKey,
  };

  if (!env.configured) {
    return {
      configured: false,
      connected: false,
      config: baseConfig,
      tablesFound: [] as string[],
      missingTables: [...REQUIRED_SUPABASE_TABLES],
      avatarsBucketReady: false,
      needsAdminSetup: false,
      error:
        'Variabel VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum diisi di file .env.',
    };
  }

  const adminClient = createServerAdminClient();
  const anonClient = createServerAnonClient();
  const probeClient = adminClient ?? anonClient;

  if (!probeClient) {
    return {
      configured: false,
      connected: false,
      config: baseConfig,
      tablesFound: [] as string[],
      missingTables: [...REQUIRED_SUPABASE_TABLES],
      avatarsBucketReady: false,
      needsAdminSetup: false,
      error: 'Gagal menginisialisasi klien Supabase server.',
    };
  }

  const tablesFound: string[] = [];
  const missingTables: string[] = [];
  let connectionError: string | undefined;

  for (const tbl of REQUIRED_SUPABASE_TABLES) {
    const { error } = await probeClient
      .from(tbl)
      .select('*', { head: true, count: 'exact' });

    if (!error) {
      tablesFound.push(tbl);
    } else if (
      error.code === 'PGRST205' ||
      error.message.includes('Could not find the table') ||
      error.message.includes('does not exist')
    ) {
      missingTables.push(tbl);
    } else if (
      error.code === '42501' ||
      error.message.toLowerCase().includes('permission denied')
    ) {
      // Tabel ada dan terlindungi oleh RLS (klien anon tidak memiliki akses tanpa login)
      tablesFound.push(tbl);
    } else {
      missingTables.push(tbl);
      if (!connectionError) {
        connectionError = error.message;
      }
    }
  }

  let avatarsBucketReady = false;
  if (adminClient) {
    const { data: bucket, error: bucketErr } =
      await adminClient.storage.getBucket('avatars');
    avatarsBucketReady = Boolean(bucket && !bucketErr);
  }

  let needsAdminSetup = false;
  if (adminClient && missingTables.length === 0) {
    const { count, error: countErr } = await adminClient
      .from('profiles')
      .select('id', { head: true, count: 'exact' })
      .eq('role', 'admin');
    if (!countErr && (count ?? 0) === 0) {
      needsAdminSetup = true;
    }
  }

  const connected = tablesFound.length > 0 || !connectionError;

  return {
    configured: true,
    connected,
    config: baseConfig,
    tablesFound,
    missingTables,
    avatarsBucketReady,
    needsAdminSetup,
    error: connectionError,
  };
}

export function createSupabaseAdminRouter(): Router {
  const router = Router();

  // Status konfigurasi & skema Supabase
  router.get('/status', async (_req: Request, res: Response) => {
    try {
      const status = await getSupabaseConnectionStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({
        configured: false,
        connected: false,
        config: {
          supabaseHost: '-',
          hasAnonKey: false,
          hasServiceRoleKey: false,
        },
        tablesFound: [],
        missingTables: [...REQUIRED_SUPABASE_TABLES],
        avatarsBucketReady: false,
        needsAdminSetup: false,
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memeriksa status koneksi Supabase.',
      });
    }
  });

  // Login mendukung Email atau Username secara aman tanpa membocorkan daftar akun ke publik
  router.post('/login', async (req: Request, res: Response) => {
    const identifier = String(req.body?.identifier ?? req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (!identifier || !password) {
      res.status(400).json({
        error: 'Username/email dan password wajib diisi.',
      });
      return;
    }

    const anonClient = createServerAnonClient();
    const adminClient = createServerAdminClient();
    if (!anonClient) {
      res.status(503).json({
        error: 'Konfigurasi Supabase belum lengkap pada server.',
      });
      return;
    }

    let resolvedEmail = identifier;
    if (!identifier.includes('@')) {
      if (adminClient) {
        const { data: profileMatch } = await adminClient
          .from('profiles')
          .select('email, username')
          .ilike('username', identifier)
          .maybeSingle();

        resolvedEmail =
          profileMatch?.email?.trim() ||
          buildSyntheticSipondokEmail(identifier);
      } else {
        resolvedEmail = buildSyntheticSipondokEmail(identifier);
      }
    }

    const { data: authData, error: authError } =
      await anonClient.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });

    if (authError || !authData.session || !authData.user) {
      res.status(401).json({
        error:
          !identifier.includes('@') && !adminClient
            ? 'Username/email atau password salah. Jika akun memakai email eksternal, masuk dengan alamat email Anda.'
            : 'Username/email atau password salah.',
      });
      return;
    }

    const profileFetcher = adminClient ?? anonClient;
    const { data: profile, error: profileErr } = await profileFetcher
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (profileErr || !profile) {
      res.status(403).json({
        error:
          'Akun login ditemukan, tetapi profil pengguna belum tersedia di tabel public.profiles.',
      });
      return;
    }

    res.json({
      session: {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
      },
      user: profile,
    });
  });

  // Bootstrap admin pertama (terkunci permanen setelah minimal 1 admin ada)
  router.post('/setup-first-admin', async (req: Request, res: Response) => {
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();

    if (!adminClient || !anonClient) {
      res.status(503).json({
        error:
          'SUPABASE_SERVICE_ROLE_KEY belum diatur pada server (.env). Tambahkan kunci service role di sisi server atau buat admin langsung via Supabase Dashboard.',
      });
      return;
    }

    const { count, error: countErr } = await adminClient
      .from('profiles')
      .select('id', { head: true, count: 'exact' })
      .eq('role', 'admin');

    if (countErr) {
      res.status(500).json({
        error: `Gagal memeriksa tabel profiles: ${countErr.message}`,
      });
      return;
    }

    if ((count ?? 0) > 0) {
      res.status(403).json({
        error:
          'Akun admin pertama sudah terdaftar. Pendaftaran admin lanjutan hanya dapat dilakukan dari halaman Manajemen Pengguna oleh Admin.',
      });
      return;
    }

    const namaLengkap = String(req.body?.nama_lengkap ?? '').trim();
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const emailInput = String(req.body?.email ?? '').trim().toLowerCase();
    const noWa = req.body?.no_wa ? String(req.body.no_wa).trim() : null;
    const password = String(req.body?.password ?? '');

    if (namaLengkap.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
      res.status(400).json({
        error:
          'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const finalEmail = emailInput || buildSyntheticSipondokEmail(username);

    const { data: createdAuth, error: createErr } =
      await adminClient.auth.admin.createUser({
        email: finalEmail,
        password,
        email_confirm: true,
        user_metadata: {
          nama_lengkap: namaLengkap,
          username,
          no_wa: noWa,
        },
      });

    if (createErr || !createdAuth.user) {
      res.status(400).json({
        error: createErr?.message ?? 'Gagal membuat akun admin di Supabase Auth.',
      });
      return;
    }

    const { data: updatedProfile, error: updateErr } = await adminClient
      .from('profiles')
      .upsert(
        {
          id: createdAuth.user.id,
          nama_lengkap: namaLengkap,
          username,
          email: finalEmail,
          no_wa: noWa,
          role: 'admin',
          jabatan: 'Kepala Tata Usaha & Bendahara Pondok',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (updateErr || !updatedProfile) {
      res.status(500).json({
        error:
          updateErr?.message ?? 'Akun Auth dibuat, tetapi gagal memperbarui profil admin.',
      });
      return;
    }

    const { data: signInData, error: signInErr } =
      await anonClient.auth.signInWithPassword({
        email: finalEmail,
        password,
      });

    if (signInErr || !signInData.session) {
      res.status(201).json({
        session: null,
        user: updatedProfile,
      });
      return;
    }

    res.status(201).json({
      session: {
        access_token: signInData.session.access_token,
        refresh_token: signInData.session.refresh_token,
      },
      user: updatedProfile,
    });
  });

  // Pembuatan user baru oleh Admin (tidak menimpa sesi login Admin di browser)
  router.post('/users', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi dibutuhkan.' });
      return;
    }

    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient) {
      res.status(503).json({
        error:
          'SUPABASE_SERVICE_ROLE_KEY belum diatur di file .env server. Tambahkan kunci service role di sisi server untuk membuat akun pengguna baru dari dashboard.',
      });
      return;
    }

    const { data: callerAuth, error: callerErr } =
      await adminClient.auth.getUser(token);
    if (callerErr || !callerAuth.user) {
      res.status(401).json({ error: 'Sesi admin tidak valid atau sudah berakhir.' });
      return;
    }

    const { data: callerProfile, error: callerProfErr } = await adminClient
      .from('profiles')
      .select('role')
      .eq('id', callerAuth.user.id)
      .maybeSingle();

    if (callerProfErr || callerProfile?.role !== 'admin') {
      res.status(403).json({
        error: 'Akses ditolak: hanya Staf Administrasi yang dapat membuat akun pengguna.',
      });
      return;
    }

    const namaLengkap = String(req.body?.nama_lengkap ?? '').trim();
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const emailInput = String(req.body?.email ?? '').trim().toLowerCase();
    const noWa = req.body?.no_wa ? String(req.body.no_wa).trim() : null;
    const password = String(req.body?.password ?? '');
    const role = req.body?.role === 'admin' ? 'admin' : 'wali_santri';
    const jabatan = req.body?.jabatan
      ? String(req.body.jabatan).trim()
      : role === 'admin'
        ? 'Staf Administrasi Keuangan'
        : 'Wali Santri';
    const santriId =
      req.body?.santri_id !== undefined &&
      req.body?.santri_id !== null &&
      req.body?.santri_id !== ''
        ? Number(req.body.santri_id)
        : null;

    if (namaLengkap.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
      res.status(400).json({
        error:
          'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const { data: existingUsername } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('username', username)
      .maybeSingle();

    if (existingUsername) {
      res.status(409).json({
        error: `Username "${username}" sudah terdaftar. Gunakan username lain.`,
      });
      return;
    }

    const finalEmail = emailInput || buildSyntheticSipondokEmail(username);

    const { data: createdAuth, error: createErr } =
      await adminClient.auth.admin.createUser({
        email: finalEmail,
        password,
        email_confirm: true,
        user_metadata: {
          nama_lengkap: namaLengkap,
          username,
          no_wa: noWa,
        },
      });

    if (createErr || !createdAuth.user) {
      res.status(400).json({
        error:
          createErr?.message ?? 'Gagal membuat akun pengguna baru di Supabase Auth.',
      });
      return;
    }

    const { data: newProfile, error: profErr } = await adminClient
      .from('profiles')
      .upsert(
        {
          id: createdAuth.user.id,
          nama_lengkap: namaLengkap,
          username,
          email: finalEmail,
          no_wa: noWa,
          role,
          jabatan,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (profErr || !newProfile) {
      res.status(500).json({
        error: profErr?.message ?? 'Gagal menyimpan profil pengguna baru.',
      });
      return;
    }

    if (role === 'wali_santri' && santriId && Number.isFinite(santriId)) {
      await adminClient
        .from('santri')
        .update({ wali_user_id: newProfile.id })
        .eq('id', santriId);
    }

    res.status(201).json({ user: newProfile });
  });

  return router;
}
