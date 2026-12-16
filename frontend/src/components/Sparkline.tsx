interface SparklineProps {
  bins: number[];
  accent?: boolean;
}

export function Sparkline({ bins, accent = false }: SparklineProps) {
  const count = bins.length;
  if (count === 2) {
    return (
      <svg
        width="48"
        height="10"
        viewBox="0 0 48 10"
        className={accent ? 'text-accent' : 'text-text-secondary opacity-60'}
        aria-hidden="true"
      >
        <rect x="0" y={10 - bins[0]} width="20" height={bins[0]} fill="currentColor" />
        <rect x="28" y={10 - bins[1]} width="20" height={bins[1]} fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      width="48"
      height="10"
      viewBox="0 0 48 10"
      className={accent ? 'text-accent' : 'text-text-secondary opacity-60'}
      aria-hidden="true"
    >
      {bins.slice(0, 7).map((h, idx) => {
        const clamped = Math.max(1, Math.min(10, h));
        return (
          <rect
            key={idx}
            x={idx * 7}
            y={10 - clamped}
            width="5"
            height={clamped}
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}
