import JetBrainsMono from "@/assets/fonts/jetbrainsmono-regular.ttf";
import NewsreaderRegular from "@/assets/fonts/newsreader-regular.ttf";
import NewsreaderSemiBold from "@/assets/fonts/newsreader-semibold.ttf";
import { siteConfig } from "@/site-config";
import { Resvg } from "@resvg/resvg-js";
import type { APIContext } from "astro";
import satori, { type SatoriOptions } from "satori";
import { html } from "satori-html";

const ogOptions: SatoriOptions = {
  fonts: [
    { data: Buffer.from(NewsreaderRegular), name: "Newsreader", style: "normal", weight: 400 },
    { data: Buffer.from(NewsreaderSemiBold), name: "Newsreader", style: "normal", weight: 600 },
    { data: Buffer.from(JetBrainsMono), name: "JetBrains Mono", style: "normal", weight: 400 },
  ],
  height: 630,
  width: 1200,
};

export async function GET(context: APIContext) {
  const host = context.site?.host ?? "aggrawal-ankur.github.io";
  const markup = html`<div tw="flex flex-col w-full h-full px-20 py-16" style="background-color: #131313; font-family: Newsreader;">
    <p tw="text-2xl mb-10 tracking-widest uppercase" style="font-family: JetBrains Mono; color: #9ca3af;">
      Notes &amp; Writings
    </p>
    <h1 tw="text-7xl leading-tight mb-8" style="color: #f4f4f5; font-weight: 600;">
      ${siteConfig.title}
    </h1>
    <p tw="text-3xl leading-relaxed" style="color: #d4d4d4;">
      ${siteConfig.description.split("\n")[0]}
    </p>
    <div tw="flex flex-1"></div>
    <div tw="flex justify-end w-full">
      <p tw="text-lg tracking-wide" style="font-family: JetBrains Mono; color: #888888;">
        ${host}
      </p>
    </div>
  </div>`;

  const svg = await satori(markup, ogOptions);
  const png = new Resvg(svg).render().asPng();
  return new Response(new Uint8Array(png), {
    headers: {
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Type": "image/png",
    },
  });
}

