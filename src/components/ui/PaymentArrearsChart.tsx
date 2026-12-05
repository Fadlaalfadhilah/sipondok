import type { MonthlyChartPoint } from '../../types/sipondok';
import { MonthlyPaymentsChart } from './LuxuryCharts';

interface PaymentArrearsChartProps {
  data: MonthlyChartPoint[];
  isPreviewData?: boolean;
}

export function PaymentArrearsChart({
  data,
  isPreviewData = false,
}: PaymentArrearsChartProps) {
  return (
    <MonthlyPaymentsChart data={data} isPreviewData={isPreviewData} />
  );
}
