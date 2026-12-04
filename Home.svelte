<script lang="ts">
  import { appearance, palettesFor } from '../../lib/appearance';
  import { apiPath } from '../../lib/api';
  import type { UiContext } from '../../lib/ui-extensions';
  import { fonts, preferences, shadePalette } from './appearance/preferences';

  let { context }: { context: UiContext } = $props();
  // Braille blanks keep the two layers aligned in the fallback font.
  // The three leaves follow the Pipal website's peepal illustration.
  const treeWood = `             ⢀⡇
             ⢠⢳
            ⣴⣿⢸⣧⡀
           ⣼⢧⡃⢋⡼⣧
           ⢿⣦⡃⣋⣴⣿
           ⠈⠛⢳⡟⠟⠁⡴
          ⢀  ⢸⣇⣠⡞⠁
          ⢹⡆ ⢸⡟⠉
           ⠳⣦⣼⡇
             ⢹⡇
             ⢸⡇
            ⢀⣸⣧⡀
        ⢀⣠⣴⣾⠛⣻⡟⣿⠿⢶⣄⡀
  ⠐⠒⣤⣠⣤⡶⡿⠉⢠⠇ ⣿⠁⣿  ⠹⡿⢦⣤⣤⣤⣀⣤⠤
⣀⣠⡶⠟⠛⠉ ⣰⠃⡠⡼⢀⠎⣿ ⣿   ⢳⠤⣈⠛⢭⡉⠙⠛⠶
⠉⠉ ⢀⣠⡴⡞⠁⠘⣰⠃ ⢀⡟ ⢻⢦  ⠈⣧⠈⠁ ⠉⠓⠂
  ⢰⠋⠥⠞⠁⣠⠞⡇  ⣸⢧ ⠘⡇⠧  ⢿⠳⣄⣀⣀
      ⢰⠃⡰⠃ ⢀⡟⠸⠄ ⡷   ⠈⠃⠈⠉⠛⠦
           ⠸⠇   ⠃`.replaceAll(' ', '\u2800');
  const treeLeaves = `                    ⢀⣠⣤⣾
     ⣄⣀           ⢀⣴⠟⠝⣽⡿
     ⣿⡙⡟⣶⣄       ⢠⢏⠣⠡⣚⢵⠇
     ⣷⣍⡊⢡⢿⣧      ⡾⠘⢐⣛⢵⠞
     ⢹⣭⣛⡃⢸⢸⡇     ⢃⣚⣩⠴⠋
      ⢻⣝⣛⠃⢸⡿     ⠉⠉
       ⠙⠿⣿⡇⠇`.replaceAll(' ', '\u2800');
  const palettes = { light: palettesFor('light'), dark: palettesFor('dark') };
  let paletteId = $derived($appearance.scheme === 'dark' ? $appearance.darkTheme : $appearance.lightTheme);
  let theme = $derived(palettes[$appearance.scheme].find(item => item.id === paletteId)?.name ?? paletteId);
  let accent = $derived($shadePalette ? $preferences.accent : 'theme');
  let accentHex = $state('');
  $effect(() => {
    // Both stores apply their CSS variables before Svelte flushes this effect.
    void $appearance;
    void $preferences.accent;
    const color = getComputedStyle(document.documentElement).getPropertyValue('--pipal-accent').trim();
    accentHex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : '';
  });
  let level = $derived(context.thinkingLevel);
  let thinking = $derived(level === 'xhigh' ? 'extra high' : (level || 'auto').toLowerCase());
  let slash = $derived(context.model.indexOf('/'));
  let host = $state<readonly string[] | string>('Loading…');
  let hostRequest: AbortController | undefined;

  const interfaceFeatures = new Map([
    ['prompt-starters', 'Prompt starters'],
    ['shade', 'Shade themes and notes']
  ]);
  const serverFeatures = new Map([
    ['pipal.delegate', 'Delegate to specialists'],
    ['pipal.system-diagnostics', 'Inspect system health'],
    ['codemode', 'Combine tool calls in Code Mode'],
    ['pipal.web-artifacts', 'Publish web previews'],
    ['pipal.web-search', 'Search the web via the model provider'],
    ['pipal.public-web', 'Read public URLs and search the web'],
    ['shade', 'Store notes'],
    ['pipal.coding', 'Edit and publish project files'],
    ['pipal.bash', 'Run Bash commands'],
    ['pipal.project-read', 'Read and search project files'],
    ['pipal.workspace', 'Browse workspace files']
  ]);

  function featureLabel(id: string, labels: ReadonlyMap<string, string>) {
    if (labels === serverFeatures && id.startsWith('mcp.')) return 'Use ' + id.slice(4) + ' MCP tools';
    const words = id.replace(/[._/-]+/g, ' ').trim() || id;
    return labels.get(id) ?? words.charAt(0).toUpperCase() + words.slice(1);
  }

  async function loadHost() {
    hostRequest?.abort();
    const controller = new AbortController();
    hostRequest = controller;
    const { signal } = controller;
    try {
      const response = await fetch(apiPath('extensions'), { signal });
      const data = await response.json();
      if (signal.aborted) return;

      if (response.status === 404 && data?.error === 'Unknown endpoint.') {
        host = 'This server version doesn’t list extensions';
      } else if (response.ok && Array.isArray(data) && data.every(name => typeof name === 'string')) {
        host = data;
      } else {
        host = 'Couldn’t load list';
      }
    } catch {
      if (!signal.aborted) host = 'Couldn’t load list';
    }
  }

  let shown = $derived($preferences.home === 'on');
  $effect(() => {
    if (!shown) return;
    void loadHost();
    return () => {
      hostRequest?.abort();
      hostRequest = undefined;
    };
  });
</script>

{#snippet inventory(names: readonly string[] | string, labels: ReadonlyMap<string, string>)}
  {#if typeof names === 'string'}
    <span class="muted">{names}</span>
  {:else if names.length}
    <ul class="names">
      {#each names as name (name)}<li title={name}>{featureLabel(name, labels)}</li>{/each}
    </ul>
  {:else}
    <span class="muted">None</span>
  {/if}
{/snippet}

{#snippet key(label: string)}
  <dt><span class="branch" aria-hidden="true"></span>{label}</dt>
{/snippet}

{#if shown}
  <section class="shade-home" aria-label="New chat">
    <div class="readout">
      <div class="peepal" aria-hidden="true"><span class="wood">{treeWood}</span><span class="leaves">{treeLeaves}</span></div>
      <div class="status">
        <section class="runtime">
          <h2>runtime</h2>
          <dl>
            <div class="row">{@render key('profile')}<dd>{context.profile}</dd></div>
            {#if slash > 0}
              <div class="row">{@render key('provider')}<dd>{context.model.slice(0, slash)}</dd></div>
            {/if}
            <div class="row">
              {@render key('model')}
              <dd>{context.model.slice(slash + 1)} <span class="muted" class:auto-thinking={!level} title="Thinking level">· {thinking}</span></dd>
            </div>
          </dl>
        </section>
        <section class="workspace">
          <h2>workspace</h2>
          <dl>
            <div class="row">
              {@render key('theme')}
              <dd>
                {theme} <span class="muted">· {$appearance.scheme}</span>
                {#if $shadePalette}
                  <span class="palette" aria-hidden="true">{#each ['fg', 'cyan', 'magenta', 'blue', 'yellow', 'green', 'red', 'accent'] as color}<i style:background={'var(--palette-' + color + ')'}></i>{/each}</span>
                {/if}
              </dd>
            </div>
            <div class="row">
              {@render key('accent')}
              <dd>
                <i class="swatch" aria-hidden="true"></i>{accent === 'theme' ? 'Theme default' : accent}
                {#if accentHex}<span class="muted">{accentHex}</span>{/if}
              </dd>
            </div>
            <div class="row">{@render key('font')}<dd>{fonts[$preferences.font]}</dd></div>
            <div class="row">{@render key('layout')}<dd>{$preferences.size} <span class="muted">· {$appearance.corners}</span></dd></div>
            <div class="row">
              {@render key('features')}
              <dd>
                <details ontoggle={event => {
                  if (event.currentTarget.open && hostRequest) void loadHost();
                }}>
                  <summary aria-label="Enabled features">
                    {context.uiExtensions?.length ?? '—'} interface <span class="muted">·</span>
                    {typeof host === 'string' ? host : host.length + ' server'}
                  </summary>
                  <div class="inventory">
                    <h3>Chat interface</h3>
                    {@render inventory(context.uiExtensions ?? 'Couldn’t load list', interfaceFeatures)}
                    <h3>Pipal server</h3>
                    {@render inventory(host, serverFeatures)}
                    {#if Array.isArray(host) && host.length}
                      <p>Tool access depends on the chat profile and workspace.</p>
                    {/if}
                  </div>
                </details>
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
    <h1><span class="caret" aria-hidden="true">❯</span> What are we working on?<span class="cursor" aria-hidden="true"></span></h1>
  </section>
{/if}

<style>
  :global(.welcome:has(.shade-home) > .welcome-title) { display:none; }

  .shade-home {
    --ink:var(--shade-accent-ink,var(--pipal-accent));
    container-type:inline-size;
    min-width:0;
    padding-block:.5rem;
    color:var(--pipal-foreground);
    font-family:var(--pipal-font-mono,monospace);
  }
  .readout {
    display:grid;
    grid-template-columns:auto minmax(0,48ch);
    align-items:center;
    justify-content:center;
    gap:clamp(1.5rem,4cqi,2.5rem);
    font-size:var(--shade-ui,.8125rem);
    line-height:1.6;
  }
  .peepal {
    --wood:color-mix(in oklab,var(--palette-green) 45%,var(--pipal-foreground));
    display:grid;
    justify-self:center;
    white-space:pre;
    direction:ltr;
    user-select:none;
    font:clamp(.6rem,1.75cqi,.72rem)/1.04 monospace;
    color:var(--wood);
    -webkit-text-stroke:.012em;
  }
  .peepal span { grid-area:1/1; }
  .wood { mask-image:linear-gradient(#000 65%,rgb(0 0 0 / 70%)); }
  .leaves { color:color-mix(in oklab,var(--wood) 80%,var(--pipal-background)); }
  .status { display:grid; gap:1.1em; min-width:0; }
  .runtime { --tone:var(--palette-green); }
  .workspace { --tone:var(--palette-blue); }
  .status section {
    min-width:0;
    --heading-ink:light-dark(oklch(from var(--tone) min(l, .45) c h), oklch(from var(--tone) max(l, .75) c h));
  }
  h2 {
    display:flex;
    align-items:center;
    gap:1ch;
    margin:0 0 .25em;
    color:var(--heading-ink);
    font:inherit;
    font-weight:600;
  }
  h2::after {
    content:"";
    flex:1;
    border-top:1px solid var(--line);
  }
  dl, dd { margin:0; }
  .row { display:grid; grid-template-columns:12ch minmax(0,1fr); }
  dt {
    white-space:nowrap;
    color:var(--shade-subtle,var(--muted));
  }
  .branch { white-space:pre; color:var(--heading-ink); }
  .branch::before { content:"├─ "; }
  /* Pipal adds the thinking picker only for models with selectable reasoning levels. */
  :global(.work:not(:has([data-field="thinking"]))) .auto-thinking { display:none; }
  .row:last-child .branch::before { content:"└─ "; }
  dd { min-width:0; overflow-wrap:anywhere; }
  .muted, .inventory p { color:var(--shade-subtle,var(--muted)); }
  .palette { display:inline-flex; gap:.15em; margin-inline-start:.4ch; vertical-align:middle; }
  .palette i, .swatch { display:inline-block; width:.64em; height:.64em; border-radius:50%; }
  .swatch { margin-inline-end:.55ch; background:var(--pipal-accent); }
  details { margin:0; padding:0; border:0; background:transparent; font:inherit; }
  summary { cursor:pointer; width:fit-content; max-width:100%; }
  summary::marker { color:var(--muted); font-size:.85em; }
  summary:hover { text-decoration:underline; text-underline-offset:.2em; }
  summary:focus-visible { outline:2px solid var(--ink); outline-offset:2px; }
  .inventory { padding-block:.35em; }
  .inventory h3 { margin:.4em 0 .15em; font:inherit; font-weight:600; }
  .inventory p { margin:.65em 0 0; }
  .names { display:flex; flex-wrap:wrap; gap:0 .6em; margin:0; padding:0; list-style:none; }
  .names li { max-width:100%; }
  .names li:not(:last-child)::after { content:","; color:var(--muted); }
  h1 {
    margin:clamp(1rem,3vh,1.8rem) 0 0;
    text-align:center;
    font-size:clamp(1rem,3cqi,1.25rem);
    font-weight:600;
    line-height:1.4;
    letter-spacing:0;
    text-wrap:balance;
  }
  .caret { color:var(--ink); }
  .cursor {
    display:inline-block;
    width:.54em;
    height:1em;
    margin-inline-start:.23ch;
    vertical-align:-.12em;
    background:currentColor;
  }
  @media (prefers-reduced-motion:no-preference) {
    .cursor { animation:blink 1.15s step-end 3; }
    @keyframes blink { 50% { opacity:0; } }
  }
  @container (max-width:35rem) {
    .readout { grid-template-columns:minmax(0,48ch); row-gap:1rem; }
    .peepal { font-size:.4rem; }
    @media (max-height:46rem) {
      .peepal { display:none; }
    }
  }
</style>
