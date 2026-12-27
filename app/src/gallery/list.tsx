// "View all components": the title and its sentence centred, then two filters on
// the left (the type, the order) and one wall of cards. The filters live in the URL
// (/components?type=loader&sort=az&page=2), so every link reopens the same view. Under the wall,
// pages of PER_PAGE cards; the pager only shows when there is more than one page.
import { groups, items, released } from "./catalog.ts";
import { Card } from "./card.tsx";
import { ArrowRight, ChevronDown } from "./icons.tsx";
import { go, useLocation } from "./router.ts";

const PER_PAGE = 24;

const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "az", label: "A to Z" },
] as const;

/** The page numbers to show: the first, the last, and the current one with its neighbours; 0 is a gap. */
function pageNumbers(page: number, pages: number): number[] {
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1);
  const from = Math.min(Math.max(page - 1, 1), pages - 2);
  const middle = [from, from + 1, from + 2].filter((n) => n > 1 && n < pages);
  return [1, ...(middle[0] > 2 ? [0] : []), ...middle, ...(middle.at(-1)! < pages - 1 ? [0] : []), pages];
}

type FilterProps = { label: string; value: string; options: { id: string; label: string }[]; onChange: (v: string) => void };

// A pill that is a native select underneath: keyboard, screen readers and phones get the real thing.
function Filter({ label, value, options, onChange }: FilterProps) {
  return (
    <label className="filter">
      <span className="filter-value">{options.find((o) => o.id === value)?.label}</span>
      <ChevronDown className="filter-chevron" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function List() {
  const { query } = useLocation();
  const type = groups.some((g) => g.type === query.get("type")) ? query.get("type")! : "all";
  const sort = SORTS.some((s) => s.id === query.get("sort")) ? query.get("sort")! : "featured";

  // Changing a filter goes back to the first page.
  const set = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(query);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    if (key !== "page") next.delete("page");
    go("/components", next, true);
  };

  let matching = type === "all" ? items : items.filter((i) => i.type === type);
  if (sort === "az") matching = [...matching].sort((a, b) => a.title.localeCompare(b.title));
  const pages = Math.max(1, Math.ceil(matching.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(query.get("page") ?? "1", 10) || 1));
  const shown = matching.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const turn = (to: number) => {
    set("page", String(to), "1");
    window.scrollTo({ top: 0 });
  };

  return (
    <main id="content" className="section list">
      <header className="section-head">
        <h1>Components</h1>
        <p>
          {released > 0 ? (
            <>
              <b>
                {released} React {released === 1 ? "component" : "components"}.
              </b>
              <br />
              Open one, try its settings, copy the code.
            </>
          ) : (
            <>
              <b>The first components are on the way.</b>
              <br />
              Each one will come with its settings and its code.
            </>
          )}
        </p>
      </header>
      <div className="filters">
        <Filter
          label="Type"
          value={type}
          options={[{ id: "all", label: "All" }, ...groups.map((g) => ({ id: g.type, label: g.label }))]}
          onChange={(v) => set("type", v, "all")}
        />
        <Filter label="Order" value={sort} options={[...SORTS]} onChange={(v) => set("sort", v, "featured")} />
        <span className="filters-count">{String(matching.filter((i) => i.spec).length).padStart(2, "0")}</span>
      </div>
      <div className="grid">
        {shown.map((item) => (
          <Card key={item.name} item={item} />
        ))}
      </div>
      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          <button type="button" className="pager-step" disabled={page === 1} onClick={() => turn(page - 1)}>
            <ArrowRight className="pager-back" />
            <span className="pager-word">Previous</span>
          </button>
          {pageNumbers(page, pages).map((n, i) =>
            n === 0 ? (
              <span key={`gap-${i}`} className="pager-gap" aria-hidden="true">
                …
              </span>
            ) : (
              <button key={n} type="button" className="pager-num" aria-current={n === page ? "page" : undefined} onClick={() => turn(n)}>
                {n}
              </button>
            ),
          )}
          <button type="button" className="pager-step" disabled={page === pages} onClick={() => turn(page + 1)}>
            <span className="pager-word">Next</span>
            <ArrowRight />
          </button>
        </nav>
      )}
    </main>
  );
}
