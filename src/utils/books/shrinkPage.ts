import { COVER_QUALITY, COVER_WIDTH } from './coverSize';

/**
 * The page the phone's hidden WebView loads to shrink one cover (LYR-309). It posts { small }: the JPEG data:
 * URI, or null when the picture can't be resized. A string, since Hermes keeps no function source.
 */
export function shrinkPage(cover: string): string {
  // "<" escaped, so nothing in the uri can end the script
  const uri = JSON.stringify(cover).replace(/</g, '\\u003c');
  return `<!doctype html><html><body><script>
(function () {
  var post = function (small) { window.ReactNativeWebView.postMessage(JSON.stringify({ small: small })); };
  var image = new Image();
  image.onerror = function () { post(null); };
  image.onload = function () {
    try {
      var canvas = document.createElement('canvas');
      canvas.width = ${COVER_WIDTH};
      canvas.height = Math.round(image.naturalHeight * ${COVER_WIDTH} / image.naturalWidth);
      if (image.naturalWidth <= ${COVER_WIDTH}) return post(null);
      var context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      var small = canvas.toDataURL('image/jpeg', ${COVER_QUALITY});
      post(small.indexOf('data:image/jpeg') === 0 ? small : null);
    } catch (e) {
      post(null);
    }
  };
  image.src = ${uri};
})();
</script></body></html>`;
}
