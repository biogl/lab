// Catches a crash anywhere in the site and shows the error screen instead of a blank page.
import { Component, type ReactNode } from "react";
import { Broken } from "./pages.tsx";

export class Catch extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    return this.state.broken ? <Broken /> : this.props.children;
  }
}
