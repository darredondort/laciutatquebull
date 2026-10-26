import adapter from '@sveltejs/adapter-static';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    // Static adapter — the whole article is client-rendered (`ssr = false` in
    // src/routes/+page.js) and there are no server routes, so the build is a
    // plain folder of files that any static host can serve.
    //
    // `fallback` is what makes it work: with ssr=false nothing can be
    // prerendered, so SvelteKit writes the app shell to index.html and every
    // route resolves to it client-side. Without a fallback the build emits NO
    // html at all and the site 404s at the root.
    adapter: adapter({
      pages: 'build',
      assets: 'build',
      fallback: 'index.html',
      precompress: false,
      strict: false
    })
  }
};

export default config;
