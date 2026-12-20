// The home page: a hero card, text on the left and the biogl symbol in giant grey cut by the right edge, then a
// mosaic: the first component big, seven beside and under it, the green "View all" tile last. No sponsors and no testimonials.
import { Link } from "./chrome.tsx";
import { items, released } from "./catalog.ts";
import { Card, ViewAll } from "./card.tsx";
import { ArrowRight } from "./icons.tsx";
import { Logo } from "./logo.tsx";

export function Home() {
  return (
    <main id="content" className="home">
      <section className="hero-frame">
        <div className="hero hero-home">
          <Logo className="hero-mark" />
          <div className="hero-glow" aria-hidden="true" />
          <div className="hero-in">
            <h1 className="rise" style={{ "--i": 0 } as React.CSSProperties}>
              Interactive UI Library <br className="hero-br" />
              for Life Sciences
            </h1>
            <p className="hero-lead rise" style={{ "--i": 1 } as React.CSSProperties}>
              biogl is a free, open-source collection of React components.
            </p>
            <div className="hero-cta rise" style={{ "--i": 2 } as React.CSSProperties}>
              <Link to="/components" className="cta-primary cta-go">
                <span className="cta-bg" aria-hidden="true" />
                <span className="cta-label">Browse components</span>
                <ArrowRight className="cta-arrow" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section showcase">
        <header className="section-head">
          <h2>Components</h2>
          <p>{released > 0 ? "Pick one, copy its file into your project and make it your own." : "The first components are on the way."}</p>
        </header>
        <div className="mosaic">
          {items.slice(0, 8).map((item) => (
            <Card key={item.name} item={item} />
          ))}
          <ViewAll count={released} />
        </div>
      </section>
    </main>
  );
}
