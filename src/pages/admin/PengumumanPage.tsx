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
    <div className="mx-auto max-w-7xl min-w-0 space-y-6">
      {/* Hero Informasi & Kegiatan Pondok (BG 5 — Split 2 Kolom agar Penceramah di kanan tetap bersih tanpa overlay) */}
      <section
        aria-label="Header pengumuman dan kegiatan pondok"
        className="luxury-card overflow-hidden rounded-2xl border-[#C6A66B]/45"
      >
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-between gap-4 bg-[#123D32] p-6 sm:p-7 text-[#FFFDF8] lg:col-span-7">
            <div className="flex items-center gap-3">
              <SipondokLogo size="sm" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#C6A66B]">
                  Warta Resmi Pesantren
                </p>
                <p className="text-xs text-[#E5DCCB]">
                  Informasi &amp; Kegiatan Pesantren
                </p>
              </div>
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold leading-snug text-[#FFFDF8]">
                Pengumuman Resmi Pondok Pesantren Ulumul Qur&apos;an
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#E5DCCB]">
                Setiap pengumuman yang dipublikasikan di sini langsung tersinkron
                ke Portal Wali Santri secara real-time.
              </p>
            </div>
          </div>

          <div className="relative min-h-[190px] bg-[#0B261F] lg:col-span-5 lg:border-l lg:border-[#C6A66B]/30">
            <PondokPhoto
              src={PONDOK_MEDIA.kegiatanPanggung.src}
              alt={PONDOK_MEDIA.kegiatanPanggung.alt}
              priority
              className="h-full w-full"
              imgClassName="h-full w-full object-cover object-[76%_20%]"
            />
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <div className="luxury-card flex flex-col gap-3 rounded-2xl p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul atau isi pengumuman..."
              className="luxury-input py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 sm:inline-flex dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
            {(['semua', 'Informasi', 'Pembayaran', 'Kegiatan'] as const).map(
              (kat) => (
                <button
                  key={kat}
                  type="button"
                  onClick={() => setKategoriFilter(kat)}
                  className={`flex-1 sm:flex-initial rounded-lg px-2.5 py-1.5 sm:py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                    kategoriFilter === kat
                      ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                      : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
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
          className="luxury-btn-emerald inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Buat Pengumuman</span>
        </button>
      </div>

      {/* Daftar Pengumuman */}
      {filtered.length === 0 ? (
        <div className="luxury-card rounded-2xl">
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
              className="luxury-card-interactive flex flex-col justify-between rounded-2xl p-5 sm:p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                      item.kategori === 'Pembayaran'
                        ? 'border border-[#762F3B]/35 bg-[#762F3B]/10 text-[#762F3B] dark:bg-[#762F3B]/25 dark:text-[#E89AA6]'
                        : 'border border-[#C6A66B]/45 bg-[#F2ECE0] text-[#123D32] dark:bg-[#0B261F] dark:text-[#C6A66B]'
                    }`}
                  >
                    {item.kategori}
                  </span>
                  <span className="tabular-nums text-[#5A5C52] dark:text-[#C9C2B0]">
                    {formatTanggalIndonesia(item.tanggal)}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                  {item.judul}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5A5C52] dark:text-[#E5DCCB]">
                  {item.isi}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-[#E5DCCB] pt-3.5 dark:border-[#C6A66B]/20">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="luxury-btn-outline inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#C6A66B]" />
                  <span>Ubah</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item)}
                  className="luxury-btn-burgundy inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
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
              className="rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
            >
              {formError}
            </p>
          )}

          <div>
            <label
              htmlFor="ann-judul"
              className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
            >
              Judul Pengumuman
            </label>
            <input
              id="ann-judul"
              type="text"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Jadwal Penilaian Akhir Semester Ganjil"
              className="luxury-input px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ann-kategori"
                className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
              >
                Kategori
              </label>
              <select
                id="ann-kategori"
                value={kategori}
                onChange={(e) =>
                  setKategori(e.target.value as KategoriPengumuman)
                }
                className="luxury-input px-3.5 py-2 text-sm"
              >
                <option value="Informasi">Informasi</option>
                <option value="Pembayaran">Pembayaran</option>
                <option value="Kegiatan">Kegiatan</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="ann-tanggal"
                className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
              >
                Tanggal
              </label>
              <input
                id="ann-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="luxury-input px-3.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ann-isi"
              className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
            >
              Isi Pengumuman
            </label>
            <textarea
              id="ann-isi"
              rows={4}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              placeholder="Tuliskan informasi lengkap untuk wali santri..."
              className="luxury-input px-3.5 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="luxury-btn-outline rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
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
