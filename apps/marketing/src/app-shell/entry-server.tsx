import type React from "react";
import ReactDOMServer from "react-dom/server";
import { StaticRouter } from "react-router";

export interface ServerEntryConfig {
  App: React.ComponentType;
  providers?: Array<React.ComponentType<{ children: React.ReactNode }>>;
  /** Maps a request URL to the HTTP status of the response. Defaults to 200. */
  resolveStatus?: (url: string) => number;
}

export interface RenderResult {
  html: string;
  status: number;
}

export function createServerEntry(config: ServerEntryConfig) {
  const { App, providers = [], resolveStatus } = config;

  return function render(url: string): RenderResult {
    let WrappedApp: React.ReactNode = <App />;
    for (const Provider of [...providers].reverse()) {
      WrappedApp = <Provider>{WrappedApp}</Provider>;
    }

    const html = ReactDOMServer.renderToString(
      <StaticRouter location={url}>{WrappedApp}</StaticRouter>,
    );

    return {
      html,
      status: resolveStatus ? resolveStatus(url) : 200,
    };
  };
}
