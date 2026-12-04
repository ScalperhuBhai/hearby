// Hearby landing: the only script. Pauses the floating art if a pause button exists (reduced motion stops it anyway).
(function () {
  var btn = document.getElementById('pause');
  if (!btn) return;
  btn.addEventListener('click', function () {
    var on = document.body.classList.toggle('paused');
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Play motion' : 'Pause motion';
  });
})();
