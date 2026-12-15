"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { formatMoney } from "@/lib/business";
import type { Order } from "@/lib/order";
import { Magnetic } from "@/components/ui/Magnetic";

type Props = {
  order: Order;
  onConfirm: () => void;
  confirming: boolean;
  confirmed: { id: string; demo: boolean } | null;
};

function Field({ label, value, wide }: { label: string; value: string | null; wide?: boolean }) {
  if (!value) return null; // fields appear as they are filled ("Still needed" below lists the rest)
  return (
    <div className={`of ${wide ? "of-wide" : ""} ${value ? "is-set" : ""}`}>
      <dt>{label}</dt>
      <dd key={value ?? "empty"} className={value ? "of-flash" : ""}>{value ?? "—"}</dd>
    </div>
  );
}

export function OrderCard({ order, onConfirm, confirming, confirmed }: Props) {
  const reduce = useReducedMotion();
  const ready = order.missing.length === 0;
  return (
    <section className="order-card" aria-label="Your order" aria-live="polite">
      <header className="oc-head">
        <h3>Your order</h3>
        <span className={`oc-badge ${confirmed ? "ok" : ready ? "ready" : ""}`}>
          {confirmed ? "Confirmed" : ready ? "Ready to confirm" : "Filling in"}
        </span>
      </header>

      <dl className="oc-fields">
        <Field label="Name" value={order.customerName} />
        <Field label="Phone" value={order.phone} />
        <Field label="Delivery or pickup" value={order.fulfilment ? (order.fulfilment === "delivery" ? "Delivery" : "Pickup") : null} />
        <Field label="Time" value={order.time} />
        {order.fulfilment !== "pickup" && <Field label="Address" value={order.address} wide />}
      </dl>

      <div className="oc-items">
        <div className="oc-items-head"><span>Items</span><span>Price</span></div>
        {order.lines.length === 0 && <p className="oc-empty">Items appear here as you order.</p>}
        <ul>
          <AnimatePresence initial={false}>
            {order.lines.map((l) => (
              <motion.li
                key={l.id}
                layout={!reduce}
                initial={reduce ? false : { opacity: 0, y: 8, backgroundColor: "rgba(19,48,110,.16)" }}
                animate={{ opacity: 1, y: 0, backgroundColor: "rgba(19,48,110,0)" }}
                exit={reduce ? undefined : { opacity: 0, x: -12 }}
                transition={{ duration: 0.5 }}
              >
                <span className="q">{l.quantity}×</span>
                <span className="n">{l.name}{l.notes && <small>{l.notes}</small>}</span>
                <span className="p">{formatMoney(l.lineTotal)}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>

      {order.notes && <p className="oc-notes"><span>Notes</span>{order.notes}</p>}

      <div className="oc-totals">
        {order.deliveryFee > 0 && (
          <p><span>Delivery</span><span>{formatMoney(order.deliveryFee)}</span></p>
        )}
        <p className="oc-total"><span>Total</span><span key={order.total} className="of-flash">{formatMoney(order.total)}</span></p>
      </div>

      {confirmed ? (
        <p className="oc-done" role="status">
          Order <strong>{confirmed.id}</strong> confirmed{confirmed.demo ? " (demo: nothing was sent)" : ""}.
        </p>
      ) : (
        <>
          <Magnetic className="oc-confirm-wrap">
            <button type="button" className="cta oc-confirm" onClick={onConfirm} disabled={!ready || confirming}>
              {confirming ? "Confirming…" : "Confirm order"}
              <span className="cta-arrow" aria-hidden="true">
                <svg viewBox="0 0 16 16"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </button>
          </Magnetic>
          {!ready && order.lines.length > 0 && <p className="oc-missing">Still needed: {order.missing.join(", ")}</p>}
        </>
      )}
    </section>
  );
}
