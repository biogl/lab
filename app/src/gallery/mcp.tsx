// /mcp: let an agent find a component and add it. It goes through the shadcn MCP server, which reads
// the registry that lab build writes, so there is nothing of ours to install.
import { GALLERY_URL, registryUrl } from "../../../contract/site.ts";
import { Command, Tabs } from "./code.tsx";

const init = (client: string) => `npx shadcn@latest mcp init --client ${client}`;
// Codex keeps its servers in one file for every project, so there the text goes in by hand.
const CLIENTS = [
  { id: "claude", label: "Claude Code", text: init("claude") },
  { id: "cursor", label: "Cursor", text: init("cursor") },
  { id: "vscode", label: "VS Code", text: init("vscode") },
  {
    id: "codex",
    label: "Codex",
    text: `# in ~/.codex/config.toml\n[mcp_servers.shadcn]\ncommand = "npx"\nargs = ["shadcn@latest", "mcp"]`,
  },
];

export function Mcp() {
  return (
    <main id="content" className="prose-page mcp">
      <header className="prose-head">
        <h1>MCP</h1>
        <p>Let your agent find a component and add it to your project.</p>
      </header>

      <div className="legal">
        <section>
          <h2>Add biogl</h2>
          <p className="prose-text">Run this in your project.</p>
          <Command text={`npx shadcn@latest registry add "@biogl=${registryUrl("{name}")}"`} />
        </section>

        <section>
          <h2>Connect your agent</h2>
          <p className="prose-text">This sets up the shadcn MCP server, which reads biogl. Then restart your agent.</p>
          <Tabs tabs={CLIENTS.map(({ id, label, text }) => ({ id, label, body: <Command key={id} text={text} /> }))} />
        </section>

        <section>
          <h2>Ask</h2>
          <Command text="Find a chart about gene expression in @biogl and add it to this page." />
        </section>

        <section>
          <h2>Without MCP</h2>
          <p className="prose-text">
            Every component has a Copy prompt button, and <a href={`${GALLERY_URL}llms.txt`}>llms.txt</a> lists them all for any agent.
          </p>
        </section>
      </div>
    </main>
  );
}
