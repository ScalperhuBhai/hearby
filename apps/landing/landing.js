// Hearby landing: the only script. Lets visitors pause the decorative motion.
(function () {
  var btn = document.getElementById('pause');
  if (!btn) return;
  btn.addEventListener('click', function () {
    var on = document.body.classList.toggle('paused');
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Play motion' : 'Pause motion';
  });
})();
