const base =
  "inline-flex min-h-11 items-center justify-center rounded-sm px-5 text-base font-semibold transition-colors";

const variants = {
  signal: "bg-signal text-ink hover:bg-signal-deep",
  machine: "bg-machine text-white hover:bg-machine-deep",
  outline:
    "border border-machine text-machine hover:bg-machine hover:text-white",
  onMachine:
    "border border-machine-line text-white hover:border-white hover:bg-machine-deep",
};

export function buttonStyles(variant: keyof typeof variants, extra = "") {
  return `${base} ${variants[variant]} ${extra}`.trim();
}
