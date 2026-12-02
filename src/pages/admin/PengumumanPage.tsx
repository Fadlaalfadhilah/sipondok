import { useMemo, useState, type FormEvent } from 'react';
import {
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { PondokPhoto } from '../../components/ui/PondokPhoto';
import { SipondokLogo } from '../../components/ui/SipondokLogo';
import { useToast } from '../../components/ui/ToastProvider';
import { PONDOK_MEDIA } from '../../constants/pondokMedia';
import { useSipondokData } from '../../context/SipondokDataContext';
import type { PengumumanPondok } from '../../types/sipondok';
import { formatTanggalIndonesia } from '../../utils/sipondokLogic';

type KategoriPengumuman = PengumumanPondok['kategori'];

export function PengumumanPage() {
  const {
    pengumumanList,
    createPengumuman,
    updatePengumuman,
    deletePengumuman,
  } = useSipondokData();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState<
    'semua' | KategoriPengumuman
  >('semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PengumumanPondok | null>(null);

  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState<KategoriPengumuman>('Informasi');
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [isi, setIsi] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pengumumanList.filter((item) => {
      const matchKat =
        kategoriFilter === 'semua' || item.kategori === kategoriFilter;
      const matchQ =
        !q ||
        item.judul.toLowerCase().includes(q) ||
        item.isi.toLowerCase().includes(q);
      return matchKat && matchQ;
    });
  }, [pengumumanList, query, kategoriFilter]);

  function openCreate() {
    setEditingItem(null);
    setJudul('');
    setKategori('Informasi');
    setTanggal(new Date().toISOString().slice(0, 10));
    setIsi('');
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(item: PengumumanPondok) {
    setEditingItem(item);
    setJudul(item.judul);
    setKategori(item.kategori);
    setTanggal(item.tanggal);
    setIsi(item.isi);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!judul.trim() || !isi.trim()) {
      setFormError('Judul dan isi pengumuman wajib diisi.');
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      if (editingItem) {
        await updatePengumuman(editingItem.id, {
          judul: judul.trim(),
          kategori,
          tanggal,
          isi: isi.trim(),
        });
        showToast({
          variant: 'success',
          title: 'Pengumuman Diperbarui',
          message: `"${judul.trim()}" langsung tersinkron ke Portal Wali Santri.`,
        });
      } else {
        await createPengumuman({
          judul: judul.trim(),
          kategori,
          tanggal,
          isi: isi.trim(),
        });
        showToast({
          variant: 'success',
          title: 'Pengumuman Dipublikasikan',
          message: 'Informasi baru langsung dapat dibaca oleh Wali Santri.',
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: PengumumanPondok) {
    try {
      await deletePengumuman(item.id);
      showToast({
        variant: 'info',
        title: 'Pengumuman Dihapus',
        message: `"${item.judul}" telah dihapus dari daftar pengumuman.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Menghapus',
        message:
          err instanceof Error ? err.message : 'Gagal menghapus pengumuman.',
      });
    }
  }

  return (
    <div className="space-y-5">
      {/* Hero Informasi & Kegiatan Pondok (BG 5) */}
      <section
        aria-label="Header pengumuman dan kegiatan pondok"
        className="relative min-h-[160px] sm:min-h-[190px] overflow-hidden rounded-2xl border border-emerald-900/40 bg-emerald-950 text-white shadow-xs"
      >
        <PondokPhoto
          src={PONDOK_MEDIA.kegiatanPanggung.src}
          alt={PONDOK_MEDIA.kegiatanPanggung.alt}
          decorative
          className="pointer-events-none absolute inset-0 h-full w-full"
          imgClassName="h-full w-full object-cover object-[76%_22%] sm:object-[80%_20%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-950/95 via-emerald-950/80 to-emerald-950/20"
        />
        <div
          aria-hidden="true"
          className="pondok-accent-line relative z-10 h-1 w-full"
        />
        <div className="relative z-10 flex min-h-[156px] sm:min-h-[186px] flex-col justify-between p-4 sm:p-6">
          <div className="flex items-center gap-2.5">
            <SipondokLogo size="sm" className="ring-white/25" />
            <p className="text-xs font-semibold text-emerald-200">
              Informasi &amp; Kegiatan Pesantren
            </p>
          </div>
          <div className="mt-4 max-w-xl">
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Pengumuman Resmi Pondok Pesantren Ulumul Qur&apos;an
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-emerald-100/90">
              Setiap pengumuman yang dipublikasikan di sini langsung tersinkron
              ke Portal Wali Santri secara real-time.
            </p>
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul atau isi pengumuman..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 sm:inline-flex dark:bg-slate-800">
            {(['semua', 'Informasi', 'Pembayaran', 'Kegiatan'] as const).map(
              (kat) => (
                <button
                  key={kat}
                  type="button"
                  onClick={() => setKategoriFilter(kat)}
                  className={`flex-1 sm:flex-initial rounded-md px-2.5 py-1.5 sm:py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    kategoriFilter === kat
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {kat === 'semua' ? 'Semua' : kat}
                </button>
              )
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Buat Pengumuman</span>
        </button>
      </div>

      {/* Daftar Pengumuman */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <EmptyState
            icon={Megaphone}
            title="Belum ada pengumuman"
            description="Tambahkan informasi kegiatan pondok atau jadwal administrasi agar tampil di Portal Wali Santri."
            actionLabel="Buat Pengumuman"
            onAction={openCreate}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {item.kategori}
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {formatTanggalIndonesia(item.tanggal)}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {item.judul}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.isi}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Ubah</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item)}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Tambah / Edit Pengumuman */}
      <ModalDrawer
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Ubah Pengumuman Pondok' : 'Buat Pengumuman Baru'}
        subtitle="Informasi akan langsung tampil di menu Pengumuman Portal Wali Santri."
        variant="modal"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {formError}
            </p>
          )}

          <div>
            <label
              htmlFor="ann-judul"
              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
            >
              Judul Pengumuman
            </label>
            <input
              id="ann-judul"
              type="text"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Jadwal Penilaian Akhir Semester Ganjil"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ann-kategori"
                className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
              >
                Kategori
              </label>
              <select
                id="ann-kategori"
                value={kategori}
                onChange={(e) =>
                  setKategori(e.target.value as KategoriPengumuman)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="Informasi">Informasi</option>
                <option value="Pembayaran">Pembayaran</option>
                <option value="Kegiatan">Kegiatan</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="ann-tanggal"
                className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
              >
                Tanggal
              </label>
              <input
                id="ann-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ann-isi"
              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
            >
              Isi Pengumuman
            </label>
            <textarea
              id="ann-isi"
              rows={4}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              placeholder="Tuliskan informasi lengkap untuk wali santri..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors"
            >
              {saving
                ? 'Menyimpan...'
                : editingItem
                  ? 'Simpan Perubahan'
                  : 'Publikasikan'}
            </button>
          </div>
        </form>
      </ModalDrawer>
    </div>
  );
}
