/* ==========================================================================
   BAPSUN — Manutenção de Placas Solares
   script.js — Interatividade completa
   ========================================================================== */

(function () {
  'use strict';

  /* ========================================================================
     CONFIGURAÇÕES GLOBAIS
     ======================================================================== */

  const CONFIG = {
    whatsappNumber: '5528999753453',
    whatsappBaseUrl: 'https://wa.me/',
    cookieStorageKey: 'bapsun_cookie_consent',
    cookieExpirationDays: 180,
  };

  /* ========================================================================
     HELPERS
     ======================================================================== */

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

  /**
   * Debounce — evita disparar função várias vezes em eventos rápidos
   */
  function debounce(fn, delay = 150) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  /**
   * Throttle com requestAnimationFrame — ideal pra scroll
   */
  function rafThrottle(fn) {
    let ticking = false;
    return function (...args) {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        fn.apply(this, args);
        ticking = false;
      });
    };
  }

  /**
   * localStorage seguro (fallback se bloqueado/privado)
   */
  const storage = {
    get(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        /* silencioso */
      }
    },
  };

  /* ========================================================================
     TOAST (feedback visual)
     ======================================================================== */

  const Toast = (() => {
    let element = null;
    let timeoutId = null;

    function ensureElement() {
      if (element) return element;
      element = $('#toast');
      if (!element) {
        element = document.createElement('div');
        element.id = 'toast';
        element.className = 'toast';
        element.setAttribute('role', 'status');
        element.setAttribute('aria-live', 'polite');
        document.body.appendChild(element);
      }
      return element;
    }

    function show(message, type = 'info', duration = 3500) {
      const el = ensureElement();
      el.textContent = message;
      el.className = 'toast';
      if (type === 'success') el.classList.add('is-success');
      if (type === 'error') el.classList.add('is-error');

      // Força reflow pra animar entrada
      void el.offsetWidth;
      el.classList.add('is-visible');

      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        el.classList.remove('is-visible');
      }, duration);
    }

    return {
      show,
      success: (msg, d) => show(msg, 'success', d),
      error: (msg, d) => show(msg, 'error', d),
      info: (msg, d) => show(msg, 'info', d),
    };
  })();

  /* ========================================================================
     HEADER — efeito no scroll + link ativo
     ======================================================================== */

  const Header = (() => {
    const header = $('#header');
    const navLinks = $$('.nav__link');
    const sections = navLinks
      .map((link) => {
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('#')) return null;
        const el = $(href);
        return el ? { link, section: el } : null;
      })
      .filter(Boolean);

    function handleScroll() {
      if (!header) return;
      const isScrolled = window.scrollY > 20;
      header.classList.toggle('is-scrolled', isScrolled);
    }

    function setupScrollSpy() {
      if (!sections.length) return;

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const target = entry.target;
            navLinks.forEach((link) => {
              const href = link.getAttribute('href');
              link.classList.toggle('is-active', href === `#${target.id}`);
            });
          });
        },
        {
          // Ativa quando a seção cruza a linha de ~30% do viewport
          rootMargin: '-30% 0px -60% 0px',
          threshold: 0,
        }
      );

      sections.forEach(({ section }) => observer.observe(section));
    }

    function init() {
      if (!header) return;
      handleScroll();
      window.addEventListener('scroll', rafThrottle(handleScroll), { passive: true });
      setupScrollSpy();
    }

    return { init };
  })();

  /* ========================================================================
     MENU MOBILE
     ======================================================================== */

  const MobileNav = (() => {
    const toggle = $('#navToggle');
    const nav = $('#nav');

    function close() {
      if (!nav || !toggle) return;
      nav.classList.remove('is-open');
      toggle.classList.remove('is-active');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Abrir menu');
    }

    function open() {
      if (!nav || !toggle) return;
      nav.classList.add('is-open');
      toggle.classList.add('is-active');
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Fechar menu');
    }

    function toggleMenu() {
      if (!nav) return;
      nav.classList.contains('is-open') ? close() : open();
    }

    function init() {
      if (!toggle || !nav) return;

      toggle.addEventListener('click', toggleMenu);

      // Fecha ao clicar em qualquer link
      $$('.nav__link', nav).forEach((link) => {
        link.addEventListener('click', close);
      });

      // Fecha ao clicar fora
      document.addEventListener('click', (e) => {
        if (!nav.classList.contains('is-open')) return;
        const isInsideNav = nav.contains(e.target);
        const isToggle = toggle.contains(e.target);
        if (!isInsideNav && !isToggle) close();
      });

      // Fecha com ESC
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && nav.classList.contains('is-open')) {
          close();
          toggle.focus();
        }
      });

      // Fecha se redimensionar pra desktop
      window.addEventListener(
        'resize',
        debounce(() => {
          if (window.innerWidth > 900) close();
        }, 200)
      );
    }

    return { init, close };
  })();

  /* ========================================================================
     SMOOTH SCROLL (fallback para navegadores sem scroll-behavior nativo)
     ======================================================================== */

  const SmoothScroll = (() => {
    function init() {
      $$('a[href^="#"]').forEach((anchor) => {
        anchor.addEventListener('click', (e) => {
          const href = anchor.getAttribute('href');
          if (!href || href === '#' || href.length < 2) return;

          const target = $(href);
          if (!target) return;

          e.preventDefault();
          const headerHeight = $('#header')?.offsetHeight || 76;
          const targetTop = target.getBoundingClientRect().top + window.scrollY - headerHeight - 16;

          window.scrollTo({
            top: targetTop,
            behavior: 'smooth',
          });

          // Atualiza URL sem pular
          if (history.pushState) {
            history.pushState(null, '', href);
          }

          // Foca o alvo pra acessibilidade
          target.setAttribute('tabindex', '-1');
          target.focus({ preventScroll: true });
        });
      });
    }

    return { init };
  })();

  /* ========================================================================
     SCROLL REVEAL (animação de entrada)
     ======================================================================== */

  const ScrollReveal = (() => {
    const SELECTOR = [
      '.highlight',
      '.service-card',
      '.process__step',
      '.feature-list li',
      '.stat-card',
      '.mission-card',
      '.gallery__item',
      '.testimonial-card',
      '.contact-form',
      '.contact-info__card',
      '.about__content',
      '.about__mission',
      '.features__text',
    ].join(',');

    function init() {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        $$(SELECTOR).forEach((el) => el.classList.add('is-visible'));
        return;
      }

      if (!('IntersectionObserver' in window)) {
        $$(SELECTOR).forEach((el) => el.classList.add('is-visible'));
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            // Stagger suave baseado em índice dentro do mesmo parent
            const el = entry.target;
            const siblings = Array.from(el.parentElement?.children || []);
            const index = siblings.indexOf(el);
            const delay = Math.min(index * 80, 320);

            setTimeout(() => {
              el.classList.add('is-visible');
            }, delay);

            observer.unobserve(el);
          });
        },
        {
          rootMargin: '0px 0px -60px 0px',
          threshold: 0.1,
        }
      );

      $$(SELECTOR).forEach((el) => {
        el.classList.add('reveal');
        observer.observe(el);
      });
    }

    return { init };
  })();

  /* ========================================================================
     CONTADORES ANIMADOS
     ======================================================================== */

  const Counters = (() => {
    function animate(el, target, duration = 1800) {
      const start = 0;
      const startTime = performance.now();
      const suffix = el.textContent.includes('%') ? '%' : '';
      const prefix = el.textContent.startsWith('+') ? '+' : '';

      function tick(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Easing easeOutCubic
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(start + (target - start) * eased);

        el.textContent = `${prefix}${current}${suffix}`;

        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          el.textContent = `${prefix}${target}${suffix}`;
        }
      }

      requestAnimationFrame(tick);
    }

    function init() {
      const counters = $$('[data-count]');
      if (!counters.length) return;

      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced || !('IntersectionObserver' in window)) {
        counters.forEach((el) => {
          const target = parseInt(el.dataset.count, 10) || 0;
          const suffix = el.textContent.includes('%') ? '%' : '';
          const prefix = el.textContent.startsWith('+') ? '+' : '';
          el.textContent = `${prefix}${target}${suffix}`;
        });
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            const target = parseInt(el.dataset.count, 10) || 0;
            animate(el, target);
            observer.unobserve(el);
          });
        },
        { threshold: 0.4 }
      );

      counters.forEach((el) => observer.observe(el));
    }

    return { init };
  })();

  /* ========================================================================
     MÁSCARA DE TELEFONE
     ======================================================================== */

  const PhoneMask = (() => {
    function format(value) {
      const digits = value.replace(/\D/g, '').slice(0, 11);

      if (digits.length === 0) return '';
      if (digits.length <= 2) return `(${digits}`;
      if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
      if (digits.length <= 10) {
        return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
      }
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
    }

    function init() {
      const input = $('#phone');
      if (!input) return;

      input.addEventListener('input', (e) => {
        const formatted = format(e.target.value);
        e.target.value = formatted;
      });

      // Mantém consistência ao colar
      input.addEventListener('paste', () => {
        setTimeout(() => {
          input.value = format(input.value);
        }, 0);
      });
    }

    return { init };
  })();

  /* ========================================================================
     VALIDAÇÃO DO FORMULÁRIO
     ======================================================================== */

  const FormValidator = (() => {
    const rules = {
      name: {
        required: true,
        minLength: 3,
        label: 'Nome',
      },
      email: {
        required: true,
        pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        label: 'E-mail',
      },
      phone: {
        required: true,
        minDigits: 10,
        label: 'Telefone',
      },
      service: {
        required: true,
        label: 'Serviço',
      },
      consent: {
        required: true,
        label: 'Consentimento',
      },
    };

    function showError(field, message) {
      const input = field;
      const errorEl = $(`[data-error-for="${input.name}"]`);

      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');

      if (errorEl) {
        errorEl.textContent = message;
      }
    }

    function clearError(field) {
      const input = field;
      const errorEl = $(`[data-error-for="${input.name}"]`);

      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');

      if (errorEl) {
        errorEl.textContent = '';
      }
    }

    function validateField(field) {
      const rule = rules[field.name];
      if (!rule) return true;

      const value = field.type === 'checkbox' ? field.checked : field.value.trim();

      // Required
      if (rule.required) {
        const isEmpty = field.type === 'checkbox' ? !value : value === '';
        if (isEmpty) {
          const message = field.type === 'checkbox'
            ? 'É necessário aceitar a Política de Privacidade.'
            : `${rule.label} é obrigatório.`;
          showError(field, message);
          return false;
        }
      }

      // Min length
      if (rule.minLength && value.length < rule.minLength) {
        showError(field, `${rule.label} deve ter pelo menos ${rule.minLength} caracteres.`);
        return false;
      }

      // Pattern
      if (rule.pattern && !rule.pattern.test(value)) {
        showError(field, `${rule.label} inválido. Verifique o formato.`);
        return false;
      }

      // Min digits (telefone)
      if (rule.minDigits) {
        const digits = value.replace(/\D/g, '');
        if (digits.length < rule.minDigits) {
          showError(field, `${rule.label} incompleto. Informe DDD + número.`);
          return false;
        }
      }

      clearError(field);
      return true;
    }

    function validateForm(form) {
      const fields = $$('input, select, textarea', form).filter(
        (f) => f.name && rules[f.name]
      );

      let isValid = true;
      let firstInvalid = null;

      fields.forEach((field) => {
        const ok = validateField(field);
        if (!ok && !firstInvalid) {
          firstInvalid = field;
          isValid = false;
        }
      });

      if (firstInvalid) {
        firstInvalid.focus();
        firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      return isValid;
    }

    function attachLiveValidation(form) {
      const fields = $$('input, select, textarea', form).filter(
        (f) => f.name && rules[f.name]
      );

      fields.forEach((field) => {
        // Valida no blur
        field.addEventListener('blur', () => validateField(field));
        // Limpa erro enquanto digita
        field.addEventListener('input', () => {
          if (field.classList.contains('is-invalid')) {
            validateField(field);
          }
        });
        // Checkbox valida no change
        if (field.type === 'checkbox') {
          field.addEventListener('change', () => validateField(field));
        }
      });
    }

    return { validateForm, attachLiveValidation };
  })();

  /* ========================================================================
     CONTACT FORM — envio via WhatsApp
     ======================================================================== */

  const ContactForm = (() => {
    const form = $('#contactForm');

    function buildWhatsAppMessage(data) {
      const lines = [
        'Olá, Bapsun! Vim pelo site e gostaria de solicitar um orçamento.',
        '',
        `*Nome:* ${data.name}`,
        `*E-mail:* ${data.email}`,
        `*Telefone:* ${data.phone}`,
        `*Serviço:* ${data.service}`,
      ];

      if (data.message) {
        lines.push('', `*Mensagem:* ${data.message}`);
      }

      return lines.join('\n');
    }

    function handleSubmit(e) {
      e.preventDefault();

      const isValid = FormValidator.validateForm(form);
      if (!isValid) {
        Toast.error('Por favor, corrija os campos destacados.');
        return;
      }

      const formData = new FormData(form);
      const data = {
        name: (formData.get('name') || '').toString().trim(),
        email: (formData.get('email') || '').toString().trim(),
        phone: (formData.get('phone') || '').toString().trim(),
        service: (formData.get('service') || '').toString().trim(),
        message: (formData.get('message') || '').toString().trim(),
      };

      const message = buildWhatsAppMessage(data);
      const url = `${CONFIG.whatsappBaseUrl}${CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;

      Toast.success('Redirecionando para o WhatsApp...');
      setTimeout(() => {
        window.open(url, '_blank', 'noopener');
        form.reset();
        $$('.form-error').forEach((el) => (el.textContent = ''));
        $$('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
      }, 800);
    }

    function init() {
      if (!form) return;
      FormValidator.attachLiveValidation(form);
      form.addEventListener('submit', handleSubmit);
    }

    return { init };
  })();

  /* ========================================================================
     MODAIS (Política de Privacidade / Termos)
     ======================================================================== */

  const Modal = (() => {
    const FOCUSABLE_SELECTOR =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

    let lastFocusedElement = null;
    let currentModal = null;

    function open(modalId) {
      const modal = $(`#${modalId}`);
      if (!modal) return;

      lastFocusedElement = document.activeElement;
      currentModal = modal;

      modal.removeAttribute('hidden');
      modal.classList.add('is-open');
      document.body.classList.add('modal-open');

      // Preenche datas dinamicamente
      const dateSpan = $('.legal__updated span', modal);
      if (dateSpan && !dateSpan.textContent) {
        dateSpan.textContent = new Date().toLocaleDateString('pt-BR', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        });
      }

      // Foco inicial no botão fechar
      const closeBtn = $('.modal__close', modal);
      if (closeBtn) {
        setTimeout(() => closeBtn.focus(), 50);
      }

      // Trap de foco
      modal.addEventListener('keydown', trapFocus);
    }

    function close() {
      if (!currentModal) return;

      currentModal.classList.remove('is-open');
      currentModal.setAttribute('hidden', '');
      currentModal.removeEventListener('keydown', trapFocus);
      document.body.classList.remove('modal-open');

      if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus();
      }

      currentModal = null;
      lastFocusedElement = null;
    }

    function trapFocus(e) {
      if (e.key !== 'Tab') return;

      const focusables = $$(FOCUSABLE_SELECTOR, currentModal).filter(
        (el) => el.offsetParent !== null
      );
      if (!focusables.length) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    function init() {
      // Abre política
      $$('[data-open-privacy]').forEach((btn) => {
        btn.addEventListener('click', () => open('privacyModal'));
      });

      // Abre termos
      $$('[data-open-terms]').forEach((btn) => {
        btn.addEventListener('click', () => open('termsModal'));
      });

      // Fecha (overlay ou botão)
      $$('[data-close-modal]').forEach((el) => {
        el.addEventListener('click', close);
      });

      // Fecha com ESC
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && currentModal) close();
      });
    }

    return { init, open, close };
  })();

  /* ========================================================================
     COOKIE BANNER (LGPD)
     ======================================================================== */

  const CookieBanner = (() => {
    const banner = $('#cookieBanner');
    const acceptBtn = $('#cookieAccept');
    const rejectBtn = $('#cookieReject');

    function isExpired(timestamp) {
      const expirationMs = CONFIG.cookieExpirationDays * 24 * 60 * 60 * 1000;
      return Date.now() - timestamp > expirationMs;
    }

    function hasStoredDecision() {
      const stored = storage.get(CONFIG.cookieStorageKey);
      if (!stored) return false;

      try {
        const data = JSON.parse(stored);
        if (isExpired(data.timestamp)) {
          storage.remove(CONFIG.cookieStorageKey);
          return false;
        }
        return true;
      } catch {
        return false;
      }
    }

    function saveDecision(accepted) {
      storage.set(
        CONFIG.cookieStorageKey,
        JSON.stringify({
          accepted,
          timestamp: Date.now(),
        })
      );
    }

    function hide() {
      if (!banner) return;
      banner.classList.remove('is-visible');
      setTimeout(() => {
        banner.style.display = 'none';
      }, 400);
    }

    function show() {
      if (!banner) return;
      banner.style.display = 'flex';
      // Força reflow pra animar
      void banner.offsetWidth;
      requestAnimationFrame(() => {
        banner.classList.add('is-visible');
      });
    }

    function init() {
      if (!banner) return;

      if (!hasStoredDecision()) {
        // Delay pequeno pra não competir com carregamento inicial
        setTimeout(show, 1200);
      }

      acceptBtn?.addEventListener('click', () => {
        saveDecision(true);
        hide();
        // Aqui você poderia inicializar Google Analytics/Ads se aceito
        // Ex: window.gtag('consent', 'update', { analytics_storage: 'granted' });
      });

      rejectBtn?.addEventListener('click', () => {
        saveDecision(false);
        hide();
        // Ex: window.gtag('consent', 'update', { analytics_storage: 'denied' });
      });
    }

    return { init };
  })();

  /* ========================================================================
     ANO DINÂMICO NO FOOTER
     ======================================================================== */

  function setCurrentYear() {
    const yearEl = $('#currentYear');
    if (yearEl) {
      yearEl.textContent = new Date().getFullYear();
    }
  }

  /* ========================================================================
     TRACKING DE CLIQUES (opcional, para Google Ads / Analytics)
     ======================================================================== */

  function initClickTracking() {
    // Marca cliques em botões WhatsApp (útil pra conversões Ads)
    $$('a[href*="wa.me"]').forEach((link) => {
      link.addEventListener('click', () => {
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'whatsapp_click', {
            event_category: 'engagement',
            event_label: link.href,
          });
        }
      });
    });

    // Marca envio de formulário
    const form = $('#contactForm');
    if (form) {
      form.addEventListener('submit', () => {
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'form_submit', {
            event_category: 'lead',
          });
        }
      });
    }
  }

  /* ========================================================================
     BOTÃO VOLTAR AO TOPO (aparece após scroll)
     ======================================================================== */

  const BackToTop = (() => {
    let button = null;

    function create() {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'back-to-top';
      button.setAttribute('aria-label', 'Voltar ao topo');
      button.innerHTML = `
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="18 15 12 9 6 15"></polyline>
        </svg>
      `;
      document.body.appendChild(button);

      // Estilo inline pra não depender de CSS externo
      Object.assign(button.style, {
        position: 'fixed',
        bottom: '5.5rem',
        right: '1.25rem',
        zIndex: '89',
        width: '48px',
        height: '48px',
        borderRadius: '50%',
        background: '#0A2540',
        color: '#FFD700',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 8px 24px rgba(10,37,64,0.35)',
        opacity: '0',
        visibility: 'hidden',
        transform: 'translateY(10px)',
        transition: 'opacity 0.28s ease, transform 0.28s ease, visibility 0.28s ease',
      });

      button.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    function handleScroll() {
      if (!button) return;
      const shouldShow = window.scrollY > 600;
      button.style.opacity = shouldShow ? '1' : '0';
      button.style.visibility = shouldShow ? 'visible' : 'hidden';
      button.style.transform = shouldShow ? 'translateY(0)' : 'translateY(10px)';
    }

    function init() {
      create();
      handleScroll();
      window.addEventListener('scroll', rafThrottle(handleScroll), { passive: true });
    }

    return { init };
  })();

  /* ========================================================================
     INICIALIZAÇÃO GERAL
     ======================================================================== */

  function init() {
    Header.init();
    MobileNav.init();
    SmoothScroll.init();
    ScrollReveal.init();
    Counters.init();
    PhoneMask.init();
    ContactForm.init();
    Modal.init();
    CookieBanner.init();
    BackToTop.init();
    setCurrentYear();
    initClickTracking();

    // Marca que o JS carregou (útil pra debugging e CSS condicional)
    document.documentElement.classList.add('js-loaded');
  }

  // Aguarda o DOM estar pronto
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
