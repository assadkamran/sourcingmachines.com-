export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[1.3rem] leading-none tracking-tight">
      <svg viewBox="0 0 32 32" aria-hidden="true" className="size-8 shrink-0">
        <rect width="32" height="32" rx="5" className="fill-machine" />
        <rect
          x="2.5"
          y="2.5"
          width="27"
          height="27"
          rx="3"
          className="fill-none stroke-machine-line"
        />
        <path
          d="M22.5 10H9.5v6h13v6h-13"
          className="fill-none stroke-white"
          strokeWidth="3.25"
        />
      </svg>
      <span className="font-medium [font-stretch:112%]">
        Sourcing<span className="font-extrabold">Machines</span>
      </span>
    </span>
  );
}
