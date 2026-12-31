import { AppStoreBadge } from "@/components/site/app-store-badge";
import { EnvelopeMouth, GreenPhoto } from "@/components/site/art";
import { Phone } from "@/components/site/phone";
import { EnvelopeGlyph, type EnvelopeIcon } from "@/components/site/pocket";

const SLIPS: { id: string; name: string; icon: EnvelopeIcon; dollars: string; cents: string; note: string }[] = [
  { id: "rent", name: "Rent", icon: "rent", dollars: "$725", cents: ".00", note: "Fixed amount" },
  { id: "fund", name: "Emergency Fund", icon: "fund", dollars: "$155", cents: ".00", note: "20% of the rest" },
  { id: "groceries", name: "Groceries", icon: "grocery", dollars: "$232", cents: ".50", note: "30% of the rest" },
  { id: "utilities", name: "Utilities", icon: "utils", dollars: "$120", cents: ".00", note: "Fixed amount" },
];

export function Hero() {
  return (
    <section data-ground="dark" className="hero green">
      <GreenPhoto of="smiling" eager />
      <div className="wrap hero-copy">
        <h1 className="display h-hero">
          Every dollar <br />
          gets a job.
        </h1>
        <p className="on-green">
          Envelope budgeting for the two of you. No bank connection, no ads, nothing to untangle.
        </p>
        <AppStoreBadge tone="onBand" />
      </div>
      <div className="hero-stage">
        <div className="hero-slips" aria-hidden="true">
          {SLIPS.map((s) => (
            <div key={s.id} className={`slip slip-${s.id}`}>
              <div className="slip-paper">
                <p className="slip-name">
                  <EnvelopeGlyph name={s.icon} size={18} />
                  <span>{s.name}</span>
                </p>
                <p className="slip-amount">
                  {s.dollars}
                  <small>{s.cents}</small>
                </p>
                <p className="slip-note">{s.note}</p>
              </div>
            </div>
          ))}
        </div>
        <Phone
          eager
          className="hero-phone"
          src="/device/home.webp"
          alt="Sidecar's home screen: total on hand, what is unallocated, and the envelopes"
        />
      </div>
      <EnvelopeMouth />
    </section>
  );
}
