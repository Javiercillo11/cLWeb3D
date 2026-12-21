// Revelado de elementos `[data-reveal]` al entrar en el viewport.
// Solo actúa con movimiento permitido; en otro caso el contenido ya es visible.
import gsap from 'gsap';

if (document.documentElement.classList.contains('motion')) {
  const io = new IntersectionObserver(
    (entries) => {
      const shown = entries.filter((e) => e.isIntersecting).map((e) => e.target);
      if (!shown.length) return;
      shown.forEach((el) => io.unobserve(el));
      // Cada paso del proceso pide a la C su gesto de construcción.
      if (shown.some((el) => el.hasAttribute('data-gesture'))) document.dispatchEvent(new CustomEvent('c:gesture'));
      // La clase retira el estado inicial de CSS; GSAP anima desde él y limpia sus estilos al acabar.
      shown.forEach((el) => el.classList.add('is-in'));
      gsap.fromTo(
        shown,
        { opacity: 0, y: 24 },
        { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08, overwrite: true, clearProps: 'opacity,transform' },
      );
    },
    { rootMargin: '0px 0px -12% 0px' },
  );
  document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));

  // Línea de progreso del proceso: se recorre sola al llegar a la pantalla.
  const steps = document.querySelector<HTMLElement>('[data-steps]');
  if (steps) {
    steps.style.setProperty('--p', '0');
    const once = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        once.disconnect();
        gsap.to(steps, { '--p': 1, duration: 1.8, ease: 'power1.inOut' });
      },
      { threshold: 0.3 },
    );
    once.observe(steps);
  }
}
