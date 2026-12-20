// /brand: the symbol, the colors and the type, and the whole pack as one zip.
// The files live in app/public/brand; lab build zips them into /biogl-brand.zip.
import { useRef, useState } from "react";
import { BrandStudio } from "./brand-studio.tsx";
import { Logo } from "./logo.tsx";

const BASE = import.meta.env.BASE_URL;
const file = (name: string) => `${BASE}brand/${name}`;

const SYMBOLS = [
  { name: "white", ink: "#ffffff", ground: "#000000" },
  { name: "black", ink: "#000000", ground: "#ffffff" },
  { name: "green", ink: "#10ba82", ground: "#000000" },
];

const COLORS = [
  { name: "Green", hex: "#10BA82" },
  { name: "Black", hex: "#000000" },
  { name: "White", hex: "#FFFFFF" },
];

export function Brand() {
  return (
    <main id="content" className="prose-page brand">
      <header className="prose-head">
        <h1>Brand</h1>
        <p>The biogl symbol, its colors and its type, to talk about biogl.</p>
      </header>
      <a href={`${BASE}biogl-brand.zip`} download className="cta-primary brand-download">
        <span className="cta-bg" aria-hidden="true" />
        <span className="cta-label">Download all (.zip)</span>
      </a>

      <div className="legal">
        <section>
          <h2>Symbol</h2>
          <div className="brand-tiles">
            {SYMBOLS.map((s) => (
              <figure key={s.name} className="brand-tile">
                <div className="brand-swatch" style={{ background: s.ground, color: s.ink }}>
                  <Logo className="brand-symbol" />
                </div>
                <figcaption>
                  <span>{s.name[0].toUpperCase() + s.name.slice(1)}</span>
                  <span className="brand-files">
                    <a href={file(`biogl-symbol-${s.name}.svg`)} download>
                      SVG
                    </a>
                    <a href={file(`biogl-symbol-${s.name}.png`)} download>
                      PNG
                    </a>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section>
          <h2>Avatar and preview</h2>
          <div className="brand-tiles brand-tiles-two">
            <figure className="brand-tile">
              <img
                className="brand-image brand-image-square"
                src={file("biogl-avatar.png")}
                alt="The biogl avatar: the white symbol on green"
              />
              <figcaption>
                <span>Avatar, 1024 × 1024</span>
                <span className="brand-files">
                  <a href={file("biogl-avatar.png")} download>
                    PNG
                  </a>
                </span>
              </figcaption>
            </figure>
            <figure className="brand-tile">
              <img className="brand-image" src={file("biogl-preview.png")} alt="The biogl link preview" />
              <figcaption>
                <span>Link preview, 1200 × 630</span>
                <span className="brand-files">
                  <a href={file("biogl-preview.png")} download>
                    PNG
                  </a>
                </span>
              </figcaption>
            </figure>
          </div>
        </section>

        <section>
          <h2>Post</h2>
          <p className="prose-text">The band of the footer, to make a post: change it, then save an image or a 6 s video.</p>
          <BrandStudio />
        </section>

        <section>
          <h2>Colors</h2>
          <div className="brand-tiles">
            {COLORS.map((c) => (
              <Color key={c.hex} {...c} />
            ))}
          </div>
        </section>

        <section>
          <h2>Type</h2>
          <p className="prose-text">
            Inter Display SemiBold, with the tailed l (cv05). Inter is under the{" "}
            <a href="https://openfontlicense.org" target="_blank" rel="noreferrer">
              SIL Open Font License
            </a>
            .
          </p>
        </section>

        <section>
          <h2>Use</h2>
          <p className="prose-text">
            The name and the symbol belong to biogl. Anyone can use these files to show or talk about biogl, as long as it does not pass for
            biogl or harm it.
          </p>
          <p className="prose-text">
            Use the files as they are: do not stretch, rotate, outline or recolor the symbol beyond these three colors.
          </p>
        </section>

        <section>
          <h2>Credits</h2>
          <p className="prose-text">
            The symbol and the brand of biogl are by{" "}
            <a href="https://github.com/pieetie" target="_blank" rel="noreferrer">
              Pierre Natiez
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}

function Color({ name, hex }: { name: string; hex: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>(undefined);
  const copy = () =>
    void navigator.clipboard.writeText(hex).then(() => {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1500);
    });
  return (
    <figure className="brand-tile">
      <button type="button" className="brand-swatch brand-color" style={{ background: hex }} onClick={copy} aria-label={`Copy ${hex}`} />
      <figcaption>
        <span>{name}</span>
        <span className="brand-files">{copied ? "Copied" : hex}</span>
      </figcaption>
    </figure>
  );
}
