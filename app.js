/* ==========================================================================
   DentCare - app.js
   Interaction layer (progressive enhancement - the page works without JS).

   1. Glass header on scroll  -> IntersectionObserver sentinel (no scroll loop)
   2. Mobile navigation drawer -> transform/opacity animation, a11y-complete
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     1. GLASS HEADER
     A 1px sentinel sits at the very top of the page. The moment it scrolls
     out of view, the header switches to its frosted-glass state. This avoids
     a per-frame scroll listener entirely.
     --------------------------------------------------------------------- */
  var header = document.querySelector("[data-header]");
  var sentinel = document.getElementById("scroll-sentinel");

  if (header && sentinel && "IntersectionObserver" in window) {
    var headerObserver = new IntersectionObserver(
      function (entries) {
        header.classList.toggle("is-scrolled", !entries[0].isIntersecting);
      },
      { rootMargin: "0px", threshold: 0 }
    );
    headerObserver.observe(sentinel);
  } else if (header) {
    // Fallback for very old browsers: show the solid header immediately.
    header.classList.add("is-scrolled");
  }

  /* ------------------------------------------------------------------------
     2. MOBILE NAVIGATION DRAWER
     --------------------------------------------------------------------- */
  var toggle = document.querySelector("[data-nav-toggle]");
  var panel = document.querySelector("[data-nav-panel]");
  var backdrop = document.querySelector("[data-nav-backdrop]");
  var desktopQuery = window.matchMedia("(min-width: 861px)");

  if (toggle && panel) {
    var lastFocused = null;

    var openMenu = function () {
      lastFocused = document.activeElement;
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-label", "Close menu");
      panel.classList.add("is-open");
      if (backdrop) {
        backdrop.hidden = false;
        // next frame so the transition runs from the hidden state
        requestAnimationFrame(function () { backdrop.classList.add("is-open"); });
      }
      document.body.classList.add("nav-open");

      // Move focus into the drawer for keyboard users.
      var firstLink = panel.querySelector("a, button");
      if (firstLink) firstLink.focus();

      document.addEventListener("keydown", onKeydown);
    };

    var closeMenu = function (returnFocus) {
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open menu");
      panel.classList.remove("is-open");
      if (backdrop) backdrop.classList.remove("is-open");
      document.body.classList.remove("nav-open");
      document.removeEventListener("keydown", onKeydown);

      if (returnFocus !== false && lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
    };

    var isOpen = function () {
      return toggle.getAttribute("aria-expanded") === "true";
    };

    var onKeydown = function (e) {
      if (e.key === "Escape" || e.key === "Esc") {
        closeMenu();
        return;
      }
      // Simple focus trap: keep Tab cycling inside the open drawer.
      if (e.key === "Tab") {
        var focusables = panel.querySelectorAll(
          'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    toggle.addEventListener("click", function () {
      if (isOpen()) closeMenu(); else openMenu();
    });

    if (backdrop) {
      backdrop.addEventListener("click", function () { closeMenu(); });
    }

    // Close after tapping any in-drawer link (anchor navigation).
    panel.addEventListener("click", function (e) {
      var link = e.target.closest("a");
      if (link && isOpen()) closeMenu(false);
    });

    // Reset cleanly when crossing into the desktop breakpoint.
    var handleBreakpoint = function (e) {
      if (e.matches && isOpen()) closeMenu(false);
    };
    if (desktopQuery.addEventListener) {
      desktopQuery.addEventListener("change", handleBreakpoint);
    } else if (desktopQuery.addListener) {
      desktopQuery.addListener(handleBreakpoint); // Safari < 14
    }
  }

  /* ------------------------------------------------------------------------
     3. SERVICES TABS
     WAI-ARIA tab pattern with automatic activation. Panels are grid-stacked
     in CSS and cross-faded via opacity/transform (compositor-only, no reflow).
     --------------------------------------------------------------------- */
  var tabGroups = document.querySelectorAll("[data-tabs]");

  tabGroups.forEach(function (group) {
    var tabs = Array.prototype.slice.call(group.querySelectorAll("[data-tab]"));
    var panels = Array.prototype.slice.call(group.querySelectorAll("[data-panel]"));
    if (!tabs.length || !panels.length) return;

    // The [hidden] attr is only a no-JS fallback; visibility now drives state.
    panels.forEach(function (panel) { panel.removeAttribute("hidden"); });

    var activate = function (tab, setFocus) {
      tabs.forEach(function (t) {
        var selected = t === tab;
        t.setAttribute("aria-selected", selected ? "true" : "false");
        t.setAttribute("tabindex", selected ? "0" : "-1");
      });

      var targetId = tab.getAttribute("aria-controls");
      panels.forEach(function (panel) {
        panel.classList.toggle("is-active", panel.id === targetId);
      });

      if (setFocus) tab.focus();
    };

    // Pointer activation
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () { activate(tab, false); });
    });

    // Keyboard: Left/Right cycle, Home/End jump (automatic activation)
    group.querySelector('[role="tablist"]').addEventListener("keydown", function (e) {
      var current = tabs.indexOf(document.activeElement);
      if (current === -1) return;
      var next = null;

      switch (e.key) {
        case "ArrowRight":
        case "ArrowDown":
          next = (current + 1) % tabs.length;
          break;
        case "ArrowLeft":
        case "ArrowUp":
          next = (current - 1 + tabs.length) % tabs.length;
          break;
        case "Home":
          next = 0;
          break;
        case "End":
          next = tabs.length - 1;
          break;
        default:
          return;
      }
      e.preventDefault();
      activate(tabs[next], true);
    });
  });

  /* ------------------------------------------------------------------------
     4. FAQ ACCORDION
     Animates max-height (to a measured pixel value) + opacity. Only one item
     open at a time. Open panels are re-measured on resize so wrapped text is
     never clipped.
     --------------------------------------------------------------------- */
  var accordions = document.querySelectorAll("[data-accordion]");

  accordions.forEach(function (accordion) {
    var triggers = Array.prototype.slice.call(
      accordion.querySelectorAll("[data-accordion-trigger]")
    );

    var openItem = function (trigger, panel) {
      trigger.setAttribute("aria-expanded", "true");
      panel.classList.add("is-open");
      panel.style.maxHeight = panel.scrollHeight + "px";
    };

    var closeItem = function (trigger, panel) {
      trigger.setAttribute("aria-expanded", "false");
      // Set an explicit start height so the collapse transition can run.
      panel.style.maxHeight = panel.scrollHeight + "px";
      // Force reflow, then animate to 0 on the next frame.
      requestAnimationFrame(function () {
        panel.classList.remove("is-open");
        panel.style.maxHeight = "0px";
      });
    };

    triggers.forEach(function (trigger) {
      var panel = document.getElementById(trigger.getAttribute("aria-controls"));
      if (!panel) return;

      trigger.addEventListener("click", function () {
        var isOpen = trigger.getAttribute("aria-expanded") === "true";

        // One-at-a-time: close any other open item first.
        if (!isOpen) {
          triggers.forEach(function (other) {
            if (other !== trigger && other.getAttribute("aria-expanded") === "true") {
              var otherPanel = document.getElementById(other.getAttribute("aria-controls"));
              if (otherPanel) closeItem(other, otherPanel);
            }
          });
        }

        if (isOpen) closeItem(trigger, panel);
        else openItem(trigger, panel);
      });
    });

    // Re-measure any open panel after layout changes (rotate, resize).
    var resizeRaf = null;
    window.addEventListener("resize", function () {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function () {
        triggers.forEach(function (trigger) {
          if (trigger.getAttribute("aria-expanded") === "true") {
            var panel = document.getElementById(trigger.getAttribute("aria-controls"));
            if (panel) panel.style.maxHeight = panel.scrollHeight + "px";
          }
        });
      });
    });
  });

  /* ------------------------------------------------------------------------
     5. SUCCESS MODAL (accessible dialog)
     Opened after a valid booking submit. Focus-trapped, Escape/backdrop to
     close, returns focus to the trigger. Animates via opacity/transform.
     --------------------------------------------------------------------- */
  var modal = document.querySelector("[data-modal]");
  var modalDialog = modal ? modal.querySelector("[data-modal-dialog]") : null;
  var modalReturnFocus = null;

  var getModalFocusables = function () {
    return Array.prototype.slice.call(
      modal.querySelectorAll(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
    );
  };

  var onModalKeydown = function (e) {
    if (e.key === "Escape" || e.key === "Esc") {
      closeModal();
      return;
    }
    if (e.key === "Tab") {
      var f = getModalFocusables();
      if (!f.length) return;
      var first = f[0];
      var last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  var openModal = function () {
    if (!modal) return;
    modalReturnFocus = document.activeElement;
    modal.hidden = false;
    // next frame so the enter transition runs from the hidden state
    requestAnimationFrame(function () { modal.classList.add("is-open"); });
    document.body.classList.add("modal-open");
    (modalDialog || modal).focus();
    document.addEventListener("keydown", onModalKeydown);
  };

  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.classList.remove("is-open");
    document.body.classList.remove("modal-open");
    document.removeEventListener("keydown", onModalKeydown);

    // Hide from layout/AT only after the exit transition finishes.
    var dialog = modalDialog || modal;
    var finished = false;
    var finish = function () {
      if (finished) return;
      finished = true;
      modal.hidden = true;
      dialog.removeEventListener("transitionend", onEnd);
    };
    var onEnd = function (ev) { if (ev.target === dialog) finish(); };
    dialog.addEventListener("transitionend", onEnd);
    setTimeout(finish, 550);   // fallback (also covers reduced-motion)

    if (modalReturnFocus && typeof modalReturnFocus.focus === "function") {
      modalReturnFocus.focus();
    }
  }

  if (modal) {
    modal.querySelectorAll("[data-modal-close]").forEach(function (el) {
      el.addEventListener("click", closeModal);
    });
  }

  /* ------------------------------------------------------------------------
     6. BOOKING FORM
     Native validation, then open the success modal (no backend in this demo).
     --------------------------------------------------------------------- */
  var form = document.querySelector("[data-booking-form]");

  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();   // surface native field messages
        return;
      }
      openModal();
      form.reset();              // clear fields so a later booking starts fresh
    });
  }

  /* ------------------------------------------------------------------------
     Shared: reduced-motion preference
     --------------------------------------------------------------------- */
  var prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------------
     7. SCROLL-REVEAL (Intersection Observer)
     Adds .is-visible once each element enters the viewport, then unobserves.
     CSS handles the opacity/transform transition; reduced-motion shows all.
     --------------------------------------------------------------------- */
  var revealEls = document.querySelectorAll("[data-reveal], [data-reveal-group]");
  if (revealEls.length) {
    if ("IntersectionObserver" in window) {
      var revealObserver = new IntersectionObserver(
        function (entries, obs) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            var el = entry.target;
            el.classList.add("is-visible");
            obs.unobserve(el);
            // After the reveal finishes, drop the hooks so the element returns
            // to its natural CSS. This frees `will-change` and, crucially, stops
            // the reveal's `transform: none` from overriding card hover lifts
            // and the featured pricing card's elevation.
            setTimeout(function () {
              el.removeAttribute("data-reveal");
              el.removeAttribute("data-reveal-group");
              el.classList.remove("is-visible");
            }, 1400);
          });
        },
        { rootMargin: "0px 0px -10% 0px", threshold: 0.15 }
      );
      revealEls.forEach(function (el) { revealObserver.observe(el); });
    } else {
      // No IO support: reveal everything immediately.
      revealEls.forEach(function (el) { el.classList.add("is-visible"); });
    }
  }

  /* ------------------------------------------------------------------------
     8. STAT COUNTERS
     Count up from 0 to target once the group scrolls into view (easeOutExpo).
     --------------------------------------------------------------------- */
  var counterGroups = document.querySelectorAll("[data-counters]");

  counterGroups.forEach(function (group) {
    var nums = Array.prototype.slice.call(group.querySelectorAll("[data-count-to]"));
    if (!nums.length) return;

    var format = function (value, decimals) {
      return decimals > 0
        ? value.toFixed(decimals)
        : Math.round(value).toLocaleString("en-US");
    };

    var runCount = function (el) {
      var target = parseFloat(el.getAttribute("data-count-to")) || 0;
      var decimals = parseInt(el.getAttribute("data-decimals"), 10) || 0;
      var suffix = el.getAttribute("data-suffix") || "";
      var prefix = el.getAttribute("data-prefix") || "";

      if (prefersReducedMotion) {
        el.textContent = prefix + format(target, decimals) + suffix;
        return;
      }

      var duration = 1600;
      var startTime = null;
      var step = function (ts) {
        if (startTime === null) startTime = ts;
        var p = Math.min((ts - startTime) / duration, 1);
        var eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);   // easeOutExpo
        el.textContent = prefix + format(target * eased, decimals) + suffix;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };

    var startAll = function () { nums.forEach(runCount); };

    if ("IntersectionObserver" in window) {
      var countObserver = new IntersectionObserver(
        function (entries, obs) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) { startAll(); obs.disconnect(); }
          });
        },
        { threshold: 0.4 }
      );
      countObserver.observe(group);
    } else {
      startAll();
    }
  });

  /* ------------------------------------------------------------------------
     9. TESTIMONIALS CAROUSEL
     Seamless infinite loop (edge slides cloned) + autoplay that pauses on
     hover / focus / drag / hidden tab. Percent-based transform is resize-proof.
     --------------------------------------------------------------------- */
  var carousels = document.querySelectorAll("[data-carousel]");

  carousels.forEach(function (root) {
    var track = root.querySelector("[data-carousel-track]");
    var viewport = root.querySelector("[data-carousel-viewport]");
    var prevBtn = root.querySelector("[data-carousel-prev]");
    var nextBtn = root.querySelector("[data-carousel-next]");
    var dotsWrap = root.querySelector("[data-carousel-dots]");
    var realSlides = track ? Array.prototype.slice.call(track.children) : [];
    var count = realSlides.length;
    if (!track || !viewport || count < 2) return;

    // Clone the first and last slides so we can loop without a visible rewind.
    var firstClone = realSlides[0].cloneNode(true);
    var lastClone = realSlides[count - 1].cloneNode(true);
    [firstClone, lastClone].forEach(function (c) {
      c.setAttribute("aria-hidden", "true");
      c.classList.add("is-clone");
    });
    track.appendChild(firstClone);              // clone-of-first after the end
    track.insertBefore(lastClone, realSlides[0]); // clone-of-last before the start

    var slides = Array.prototype.slice.call(track.children); // count + 2
    var pos = 1;                 // track index of the first REAL slide (0 = lastClone)
    var animating = false;
    var AUTOPLAY_MS = 5500;
    var timer = null;
    var dots = [];

    if (dotsWrap) {
      for (var i = 0; i < count; i++) {
        var dot = document.createElement("button");
        dot.type = "button";
        dot.className = "carousel__dot";
        dot.setAttribute("aria-label", "Go to testimonial " + (i + 1));
        dot.dataset.index = String(i);
        dotsWrap.appendChild(dot);
        dots.push(dot);
      }
    }

    var realIndex = function () { return (((pos - 1) % count) + count) % count; };
    var setTransition = function (on) { track.style.transition = on ? "" : "none"; };

    var render = function () {
      track.style.transform = "translateX(" + (-pos * 100) + "%)";
      var ri = realIndex();
      dots.forEach(function (d, i) {
        if (i === ri) d.setAttribute("aria-current", "true");
        else d.removeAttribute("aria-current");
      });
      slides.forEach(function (s, i) {
        s.setAttribute("aria-hidden", i === pos ? "false" : "true");
      });
    };

    // If we've animated onto a clone, snap instantly to the matching real slide.
    var jumpIfClone = function () {
      if (pos !== 0 && pos !== count + 1) return;
      setTransition(false);
      pos = pos === 0 ? count : 1;
      render();
      void track.offsetHeight;   // force reflow so the snap is not animated
      setTransition(true);
    };

    // Runs once per move: snap off any clone, then release the lock. Driven by
    // transitionend, with a timeout fallback so a missing event can't deadlock.
    var settleTimer = null;
    var settle = function () {
      if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
      jumpIfClone();
      animating = false;
    };

    var go = function (newPos) {
      if (animating) return;
      animating = true;
      pos = newPos;
      setTransition(true);
      render();
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 700);   // fallback if transitionend never fires
    };
    var next = function () { go(pos + 1); };
    var prev = function () { go(pos - 1); };

    track.addEventListener("transitionend", function (e) {
      if (e.propertyName !== "transform") return;
      settle();
    });

    if (prevBtn) prevBtn.addEventListener("click", prev);
    if (nextBtn) nextBtn.addEventListener("click", next);
    dots.forEach(function (d) {
      d.addEventListener("click", function () { go(parseInt(d.dataset.index, 10) + 1); });
    });
    root.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    });

    // Autoplay (skipped under reduced motion), paused on interaction.
    function stopAuto() { if (timer) { clearInterval(timer); timer = null; } }
    var startAuto = function () {
      if (prefersReducedMotion) return;
      stopAuto();
      timer = setInterval(next, AUTOPLAY_MS);
    };
    root.addEventListener("pointerenter", stopAuto);
    root.addEventListener("pointerleave", startAuto);
    root.addEventListener("focusin", stopAuto);
    root.addEventListener("focusout", startAuto);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stopAuto(); else startAuto();
    });

    // Pointer drag / swipe
    var dragging = false, startX = 0, delta = 0, width = 1;
    viewport.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      stopAuto();
      animating = false;
      dragging = true;
      startX = e.clientX;
      width = viewport.clientWidth || 1;
      delta = 0;
      setTransition(false);
      track.classList.add("is-dragging");
      try { viewport.setPointerCapture(e.pointerId); } catch (err) {}
    });
    viewport.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      delta = e.clientX - startX;
      var pct = (delta / width) * 100;
      track.style.transform = "translateX(" + ((-pos * 100) + pct) + "%)";
    });
    var endDrag = function () {
      if (!dragging) return;
      dragging = false;
      track.classList.remove("is-dragging");
      setTransition(true);
      var threshold = width * 0.18;
      if (delta <= -threshold) next();
      else if (delta >= threshold) prev();
      else render();             // snap back to current
      delta = 0;
      startAuto();
    };
    viewport.addEventListener("pointerup", endDrag);
    viewport.addEventListener("pointercancel", endDrag);
    viewport.addEventListener("dragstart", function (e) { e.preventDefault(); });

    // Keep position correct across resizes without animating.
    window.addEventListener("resize", function () {
      setTransition(false);
      render();
      void track.offsetHeight;
      setTransition(true);
    });

    // Init (no animation on first paint)
    setTransition(false);
    render();
    void track.offsetHeight;
    setTransition(true);
    startAuto();
  });

  /* ------------------------------------------------------------------------
     10. MAGNETIC ELEMENTS
     Only on devices with a fine pointer + hover, and never under reduced
     motion. The element's CSS transform-transition smooths pull + release.
     --------------------------------------------------------------------- */
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  if (finePointer && !prefersReducedMotion) {
    document.querySelectorAll("[data-magnetic]").forEach(function (el) {
      var strength = parseFloat(el.getAttribute("data-magnetic")) || 0.3;
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - (r.left + r.width / 2)) * strength;
        var y = (e.clientY - (r.top + r.height / 2)) * strength;
        el.style.transform = "translate(" + x + "px, " + y + "px)";
      });
      el.addEventListener("pointerleave", function () {
        el.style.transform = "";
      });
    });
  }
})();
