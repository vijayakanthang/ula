import { Calculator, X } from "lucide-react";
import { useRef, useState } from "react";
export default function QuickCalc() {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, set] = useState("0"),
    [pending, stage] = useState<{ a: number; op: string }>(),
    [replace, next] = useState(false);
  function press(key: string) {
    if (key === "C") {
      set("0");
      stage(undefined);
      next(false);
      return;
    }
    if (value === "Error") {
      if (!/^\d$/.test(key)) return;
      set(key);
      next(false);
      return;
    }
    if (key === "⌫") {
      set(value.slice(0, -1) || "0");
      next(false);
      return;
    }
    if (/^[0-9.]$/.test(key)) {
      const v = replace ? "0" : value;
      if (v.length > 12 || (key === "." && v.includes("."))) return;
      set(v === "0" && key !== "." ? key : v + key);
      next(false);
      return;
    }
    const b = Number(value);
    if (key === "±" || key === "%") {
      set(String(key === "±" ? -b : b / 100));
      if (replace) {
        stage(undefined);
        next(false);
      }
      return;
    }
    if (replace && pending) {
      if (key !== "=") stage({ ...pending, op: key });
      return;
    }
    let answer = b;
    if (pending) {
      const { a, op } = pending;
      answer =
        op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : a / b;
    }
    const ok = Number.isFinite(answer);
    set(ok ? String(Number(answer.toPrecision(12))) : "Error");
    stage(ok && key !== "=" ? { a: answer, op: key } : undefined);
    next(true);
  }
  return (
    <>
      <button
        aria-label="Quick calculator"
        onClick={() => ref.current?.showModal()}
      >
        <Calculator />
      </button>
      <dialog
        className="createSheet"
        ref={ref}
        aria-label="Quick calculator"
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
      >
        <section>
          <header>
            <h2>Quick calculator</h2>
            <button
              aria-label="Close calculator"
              onClick={() => ref.current?.close()}
            >
              <X />
            </button>
          </header>
          <small>
            {pending ? pending.a + " " + pending.op : "Calculate a share"}
          </small>
          <output className="calcOutput">{value}</output>
          <div className="calcKeys">
            {"C % ⌫ ÷ 7 8 9 × 4 5 6 − 1 2 3 + ± 0 . =".split(" ").map((k) => (
              <button key={k} onClick={() => press(k)}>
                {k}
              </button>
            ))}
          </div>
        </section>
      </dialog>
    </>
  );
}
