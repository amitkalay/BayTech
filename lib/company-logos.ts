import type { Job } from "./jobs";

// Logo files in public/logos, keyed by the employer's own job board so a logo
// is never matched on a similar company name. Companies without an entry keep
// their initials.
const boardLogos: Record<string, string> = {
  "greenhouse:affirm": "affirm.svg",
  "greenhouse:airbnb": "airbnb.svg",
  "greenhouse:anthropic": "anthropic.svg",
  "greenhouse:asana": "asana.svg",
  "greenhouse:brex": "brex.svg",
  "greenhouse:chime": "chime.svg",
  "greenhouse:cloudflare": "cloudflare.svg",
  "greenhouse:coinbase": "coinbase.svg",
  "greenhouse:datadog": "datadog.svg",
  "greenhouse:discord": "discord.svg",
  "greenhouse:dropbox": "dropbox.svg",
  "greenhouse:figma": "figma.svg",
  "greenhouse:gusto": "gusto.svg",
  "greenhouse:instacart": "instacart.svg",
  "greenhouse:mongodb": "mongodb.svg",
  "greenhouse:pinterest": "pinterest.svg",
  "greenhouse:reddit": "reddit.svg",
  "greenhouse:robinhood": "robinhood.svg",
  "greenhouse:scaleai": "scale.svg",
  "greenhouse:stripe": "stripe.svg",
  "greenhouse:twitch": "twitch.svg",
  "greenhouse:waymo": "waymo.png",
  "ashby:airbyte": "airbyte.svg",
  "ashby:alchemy": "alchemy.svg",
  "ashby:baseten": "baseten.svg",
  "ashby:coderabbit": "coderabbit.svg",
  "ashby:cursor": "cursor.svg",
  "ashby:deepgram": "deepgram.svg",
  "ashby:eightsleep": "eightsleep.svg",
  "ashby:elevenlabs": "elevenlabs.svg",
  "ashby:exa": "exa.svg",
  "ashby:fal-ai": "fal.svg",
  "ashby:firecrawl": "firecrawl.svg",
  "ashby:fireworks": "fireworks.svg",
  "ashby:lambda": "lambda.svg",
  "ashby:langchain": "langchain.svg",
  "ashby:linear": "linear.svg",
  "ashby:livekit": "livekit.svg",
  "ashby:lovable": "lovable.svg",
  "ashby:midjourney": "midjourney.svg",
  "ashby:modal": "modal.svg",
  "ashby:notion": "notion.svg",
  "ashby:openai": "openai.svg",
  "ashby:patreon": "patreon.svg",
  "ashby:perplexity": "perplexity.svg",
  "ashby:poolside": "poolside.svg",
  "ashby:quizlet-inc": "quizlet.svg",
  "ashby:ramp": "ramp.svg",
  "ashby:runway": "runway.svg",
  "ashby:sentry": "sentry.svg",
  "ashby:snowflake": "snowflake.svg",
  "ashby:suno": "suno.svg",
};

export function companyLogo(job: Pick<Job, "sourceId">) {
  const board = job.sourceId?.split(":").slice(0, 2).join(":");
  const file = board && Object.hasOwn(boardLogos, board) ? boardLogos[board] : undefined;
  return file && `/logos/${file}`;
}
