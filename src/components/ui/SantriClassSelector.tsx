import { useEffect, useMemo, useRef, useState } from 'react';
import type { SantriRow } from '../../types/sipondok';
import {
  extractSortedKelasOptions,
  groupSantriByKelas,
} from '../../utils/sipondokLogic';

interface SantriClassSelectorProps {
  idPrefix: string;
  santriList: ReadonlyArray<SantriRow>;
  value: string;
  onChange: (santriId: string) => void;
  required?: boolean;
  optionalEmptyLabel?: string;
  layout?: 'row' | 'stack';
  inputClassName?: string;
  kelasLabel?: string;
  santriLabel?: string;
}

export function SantriClassSelector({
  idPrefix,
  santriList,
  value,
  onChange,
  required = false,
  optionalEmptyLabel = '— Pilih Santri —',
  layout = 'row',
  inputClassName = 'luxury-input px-3 py-2 text-xs',
  kelasLabel = '1. Pilih Kelas',
  santriLabel = '2. Pilih Santri',
}: SantriClassSelectorProps) {
  const [selectedKelas, setSelectedKelas] = useState<string>('');
  const prevValueRef = useRef<string>(value);

  const kelasOptions = useMemo(
    () => extractSortedKelasOptions(santriList),
    [santriList]
  );

  const groupedByKelas = useMemo(
    () => groupSantriByKelas(santriList),
    [santriList]
  );

  // Sinkronkan kelas terpilih ketika value diubah dari luar (mis. routeIntent atau reset form)
  useEffect(() => {
    const prevValue = prevValueRef.current;
    prevValueRef.current = value;

    if (value) {
      const matched = santriList.find((s) => String(s.id) === value);
      if (matched) {
        const nextKelas = String(matched.kelas ?? '').trim();
        setSelectedKelas(nextKelas);
      }
      return;
    }

    if (prevValue !== '' && value === '') {
      setSelectedKelas('');
    }
  }, [value, santriList]);

  const studentsInClass = useMemo(() => {
    if (!selectedKelas) return [];
    const target = selectedKelas.trim().toLowerCase();
    const bucket = groupedByKelas.find(
      (g) => g.kelas.trim().toLowerCase() === target
    );
    return bucket ? bucket.items : [];
  }, [groupedByKelas, selectedKelas]);

  const gridClass =
    layout === 'row'
      ? 'grid grid-cols-1 gap-3 sm:grid-cols-2'
      : 'space-y-3';

  return (
    <div className={gridClass}>
      <div>
        <label
          htmlFor={`${idPrefix}-kelas`}
          className="block text-xs font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
        >
          {kelasLabel}
        </label>
        <select
          id={`${idPrefix}-kelas`}
          value={selectedKelas}
          onChange={(e) => {
            const nextKelas = e.target.value;
            setSelectedKelas(nextKelas);
            onChange('');
          }}
          className={inputClassName}
        >
          <option value="">
            {kelasOptions.length === 0
              ? '— Belum ada data kelas —'
              : '— Pilih Kelas Dahulu —'}
          </option>
          {kelasOptions.map((kls) => {
            const count =
              groupedByKelas.find(
                (g) => g.kelas.toLowerCase() === kls.toLowerCase()
              )?.items.length ?? 0;
            return (
              <option key={kls} value={kls}>
                {kls} ({count} santri)
              </option>
            );
          })}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-santri`}
          className="block text-xs font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
        >
          {santriLabel}
        </label>
        <select
          id={`${idPrefix}-santri`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={!selectedKelas || studentsInClass.length === 0}
          required={required}
          className={`${inputClassName} disabled:opacity-60`}
        >
          {!selectedKelas ? (
            <option value="">— Pilih kelas di samping dahulu —</option>
          ) : studentsInClass.length === 0 ? (
            <option value="">— Tidak ada santri di kelas ini —</option>
          ) : (
            <>
              <option value="">{optionalEmptyLabel}</option>
              {studentsInClass.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama_santri} — {s.nomor_induk}
                </option>
              ))}
            </>
          )}
        </select>
      </div>
    </div>
  );
}
