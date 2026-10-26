<script>
  // Inter, self-hosted. Serving the typeface from the site's own origin keeps
  // reader IP addresses away from a third-party webfont host, which matters for
  // GDPR, and removes a render-blocking DNS + TLS handshake before first paint.
  //
  // `opsz` is the optical-size + weight variable axis pair
  // (`opsz,wght@0,14..32,100..900`). Fontsource splits the family by
  // `unicode-range`, so a reader of a Catalan page downloads only the latin
  // subsets even though every subset ships. The CSS family is 'Inter Variable'.
  import "@fontsource-variable/inter/opsz.css";
  import "@fontsource-variable/inter/opsz-italic.css";
  import "../app.css";
</script>

<slot />
