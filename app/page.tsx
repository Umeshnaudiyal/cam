import ScrollSequence from "./components/ScrollSequence";

const SPEC_ROWS = [
  ["Camera Type", "35mm Mechanical Focal-Plane SLR"],
  ["Lens Mount", "K-Bayonet Precision Steel"],
  ["Included Lens", "Kronos 50mm f/1.4 (6 elements / 5 groups)"],
  ["Shutter Speeds", "1s – 1/1000s, Bulb (fully mechanical)"],
  ["Viewfinder", "Glass Pentaprism, 0.88x, 100% coverage"],
  ["Film Advance", "Single-stroke 130° brass lever"],
  ["Body Construction", "Die-cast alloy + brushed chrome plates"],
  ["Weight (Body Only)", "540 g (1.19 lb)"],
];

export default function HomePage() {
  return (
    <main>
      <ScrollSequence />

      {/* Manifesto / Philosophy Band */}
      <section id="philosophy" className="manifesto-section">
        <div className="manifesto-inner">
          <span className="eyebrow reveal">Design Philosophy</span>
          <p className="manifesto-quote reveal reveal-delay-1">
            Built without firmware, menus, or planned obsolescence.{" "}
            <span>
              Just tensioned brass, ground glass, and the unmistakable sound of
              a mechanical shutter.
            </span>
          </p>

          <div className="manifesto-stats">
            <div className="reveal">
              <div className="mini-stat-value">142</div>
              <div className="mini-stat-label">Hand-assembled components</div>
            </div>
            <div className="reveal reveal-delay-1">
              <div className="mini-stat-value">0</div>
              <div className="mini-stat-label">Batteries required to shoot</div>
            </div>
            <div className="reveal reveal-delay-2">
              <div className="mini-stat-value">2 µm</div>
              <div className="mini-stat-label">Gear machining tolerance</div>
            </div>
            <div className="reveal reveal-delay-3">
              <div className="mini-stat-value">500</div>
              <div className="mini-stat-label">Numbered first-edition units</div>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Engineering & Craftsmanship Showcase */}
      <section id="craft" className="craft-section">
        <div className="craft-inner">
          <div className="craft-header reveal">
            <div>
              <span className="eyebrow eyebrow-dark">Inside the Body</span>
              <h2>Engineered like a mechanical timepiece.</h2>
            </div>
            <p>
              Every sub-assembly is designed to be inspected, calibrated, and
              serviced decades from now by any skilled camera technician.
            </p>
          </div>

          <div className="craft-grid">
            <article className="craft-card reveal">
              <div className="craft-card-top">
                <span className="craft-num">01 / ESCAPEMENT</span>
                <svg
                  className="craft-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 7v5l3 2" />
                </svg>
              </div>
              <div>
                <h3>Brass Timing Train</h3>
                <p>
                  Cut from solid C360 brass and dry-lubricated for consistent
                  shutter accuracy from -15 °C to +50 °C without power.
                </p>
              </div>
            </article>

            <article className="craft-card reveal reveal-delay-1">
              <div className="craft-card-top">
                <span className="craft-num">02 / PRISM</span>
                <svg
                  className="craft-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <polygon points="12 3 21 19 3 19" />
                </svg>
              </div>
              <div>
                <h3>Silver-Coated Optics</h3>
                <p>
                  High-index optical glass pentaprism paired with a split-image
                  focusing screen for effortless manual focus in low light.
                </p>
              </div>
            </article>

            <article className="craft-card reveal reveal-delay-2">
              <div className="craft-card-top">
                <span className="craft-num">03 / BARREL</span>
                <svg
                  className="craft-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <circle cx="12" cy="12" r="4.5" />
                </svg>
              </div>
              <div>
                <h3>Damped Helicoid Focus</h3>
                <p>
                  Precision-threaded anodized aluminum barrel with a 180° focus
                  throw and crisp engraved hyperfocal distance markings.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Technical Specifications */}
      <section id="specs" className="specs-section">
        <div className="specs-inner">
          <div className="specs-header reveal">
            <span className="eyebrow">Technical Specifications</span>
            <h2>Built to outlast its first owner.</h2>
            <p>
              Pure mechanical precision in a compact, balanced full-metal body
              engineered for decades of daily field photography.
            </p>
          </div>

          <div className="specs-grid">
            <div className="spec-card reveal">
              <div className="spec-value">1/1000s</div>
              <div className="spec-label">Mechanical Shutter</div>
              <p className="spec-desc">
                Horizontal cloth focal-plane shutter timed strictly by brass
                escapement gears—zero electronics required.
              </p>
            </div>

            <div className="spec-card reveal reveal-delay-1">
              <div className="spec-value">50mm f/1.4</div>
              <div className="spec-label">Standard Prime Lens</div>
              <p className="spec-desc">
                Six multi-coated optical elements in a solid metal barrel with
                clicked half-stop aperture control.
              </p>
            </div>

            <div className="spec-card reveal reveal-delay-2">
              <div className="spec-value">540 g</div>
              <div className="spec-label">Die-Cast Chassis</div>
              <p className="spec-desc">
                Brushed chrome top plate paired with textured leatherette grip
                for all-day handheld stability.
              </p>
            </div>
          </div>

          <div className="spec-table reveal">
            {SPEC_ROWS.map(([key, value]) => (
              <div key={key} className="spec-row">
                <span className="spec-row-key">{key}</span>
                <span className="spec-row-val">{value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Reservation Call to Action */}
      <section id="reserve" className="reserve-section">
        <div className="reserve-inner reveal">
          <div className="reserve-copy">
            <span className="eyebrow eyebrow-dark">First Production Run</span>
            <h2>Reserve your numbered Kronos M-1.</h2>
            <p>
              Each camera is individually assembled, optically collimated, and
              signed by its builder before leaving the studio. Includes the 50mm
              f/1.4 lens, braided leather strap, and lifetime mechanical checkup.
            </p>
          </div>

          <div className="reserve-actions">
            <div className="reserve-price">
              $1,890 <span>USD · Kit</span>
            </div>
            <a href="#overview" className="reserve-btn">
              <span>Join Allocation List</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </a>
          </div>
        </div>
      </section>

      {/* Multi-Column Editorial Footer */}
      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-grid">
            <div>
              <div className="footer-brand">KRONOS</div>
              <p className="footer-tagline">
                Independent optical instrument makers dedicated to enduring
                mechanical 35mm photography.
              </p>
            </div>

            <div className="footer-col">
              <h4>Camera</h4>
              <ul>
                <li>
                  <a href="#overview">Overview</a>
                </li>
                <li>
                  <a href="#philosophy">Philosophy</a>
                </li>
                <li>
                  <a href="#craft">Engineering</a>
                </li>
                <li>
                  <a href="#specs">Specs</a>
                </li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Optics</h4>
              <ul>
                <li>
                  <a href="#specs">50mm f/1.4 Prime</a>
                </li>
                <li>
                  <a href="#craft">Pentaprism System</a>
                </li>
                <li>
                  <a href="#craft">Shutter Service</a>
                </li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Studio</h4>
              <ul>
                <li>
                  <a href="#reserve">Allocation List</a>
                </li>
                <li>
                  <a href="#overview">Back to Top</a>
                </li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© 2026 Kronos Optical Instruments. All rights reserved.</span>
            <span>Series IV · Mechanical 35mm SLR</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
