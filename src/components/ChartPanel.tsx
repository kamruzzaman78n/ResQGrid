import React, { useEffect, useRef } from 'react';
import {
  Chart,
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
  Legend,
  type ChartConfiguration,
} from 'chart.js';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
  Legend
);

interface ChartPanelProps {
  type: 'bar' | 'line' | 'doughnut';
  labels: string[];
  datasets: Array<{
    label: string;
    data: number[];
    backgroundColor?: string | string[];
    borderColor?: string | string[];
    fill?: boolean;
    tension?: number;
  }>;
  isDark: boolean;
  height?: number;
}

export const ChartPanel: React.FC<ChartPanelProps> = ({
  type,
  labels,
  datasets,
  isDark,
  height = 240,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const textColor = isDark ? '#94A3B8' : '#475569';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';

    const config: ChartConfiguration = {
      type,
      data: {
        labels,
        datasets: datasets.map((ds) => ({
          ...ds,
          borderWidth: type === 'doughnut' ? 1 : 2,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: {
              color: textColor,
              boxWidth: 12,
              font: {
                family: "'Hind Siliguri', 'Noto Sans Bengali', 'DM Sans', sans-serif",
                size: 12,
              },
            },
          },
          tooltip: {
            backgroundColor: isDark ? '#0B1120' : '#0F172A',
            titleColor: '#F8FAFC',
            bodyColor: '#E2E8F0',
            borderColor: '#1E293B',
            borderWidth: 1,
          },
        },
        scales:
          type === 'doughnut'
            ? undefined
            : {
                x: {
                  ticks: {
                    color: textColor,
                    font: { family: "'Hind Siliguri', 'Noto Sans Bengali', sans-serif", size: 11 },
                  },
                  grid: { color: gridColor },
                },
                y: {
                  beginAtZero: true,
                  ticks: {
                    color: textColor,
                    font: { family: "'Hind Siliguri', 'Noto Sans Bengali', sans-serif", size: 11 },
                  },
                  grid: { color: gridColor },
                },
              },
      },
    };

    chartRef.current = new Chart(canvas, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, labels, datasets, isDark]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
};
