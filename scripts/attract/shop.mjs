import { readFileSync } from 'node:fs';
import { openGame } from '../perf/launch.mjs';

const css = readFileSync(new URL('./shop.css', import.meta.url), 'utf8');

// The Heavy Shop lives in the DOM, outside the world canvas. Composite it
// over the moving skyline in a separate Home Yard profile. Never touch the
// city save or advance the recording while the browser is painting the UI.
export async function openShop(browser, origin) {
  const { page, errors } = await openGame(browser, {
    origin, dev: false, prepare: page => page.emulateMedia({ reducedMotion: 'no-preference' }),
  }, 'home=1&seed=19');
  try {
    await page.addStyleTag({ content: css });
    await page.evaluate(async () => {
      const game = window.game;
      const p = game.career.profile;
      p.walletBalance = 250000;
      for (const key of Object.keys(p.coreUpgrades)) p.coreUpgrades[key] = 10;
      p.coreUpgrades.drivetrain = 9;
      p.attachments.unlockedTiers = { explosive_blade: 2, jato_thrusters: 2 };
      p.attachments.equippedBladeSlot = 'explosive_blade';
      p.attachments.equippedAuxSlot = 'jato_thrusters';
      const kit = await game.ensureKit();
      game.homeYard.openShop();
      const shop = document.querySelector('.heavy-shop');
      const backdrop = new Image();
      document.body.prepend(backdrop);
      await document.fonts.ready;

      // Source frames include the ten-frame dissolve. Replaying the clicks
      // up to an arbitrary starting index keeps all four CI workers in sync.
      const events = [
        [37, '[data-buy-core=drivetrain]'],
        [57, '[data-shop-tab=skunkworks]'], [57, '[data-part="1"]'],
        [90, '[data-buy-attachment=jato_thrusters]'],
        [110, '[data-part="0"]'],
        [143, '[data-buy-attachment=explosive_blade]'],
      ];
      let next = 0;
      window.shopFrame = async ([index, image]) => {
        while (next < events.length && index >= events[next][0]) {
          const control = shop.querySelector(events[next++][1]);
          if (!control || control.disabled) throw Error('Missing Heavy Shop selection or purchase');
          control.click();
        }
        const panel = shop.querySelector('.shop-panel');
        const part = panel.querySelector('[data-buy-core], [data-buy-attachment]');
        const id = part.dataset.buyCore ?? part.dataset.buyAttachment;
        const benefit = {
          drivetrain: 'GO FASTER', jato_thrusters: kit.JATO_HIT_MUL + '× IMPACT', explosive_blade: 'SPECIAL WEAPONS',
        }[id];
        if (!benefit) throw Error('Unexpected part ' + id);
        panel.querySelector('.shop-head').dataset.benefit = benefit;
        const reveal = Math.min(1, index / 13);
        shop.style.setProperty('--reveal', reveal);
        panel.style.opacity = reveal;
        panel.style.transform = 'translateY(' + 60 * (1 - reveal) ** 3 + 'px)';
        const elapsed = index - (events[next - 1]?.[0] ?? 0);
        for (const animation of panel.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = elapsed * 1000 / 30;
        }
        // Keep the tier, omit the redundant equipped-slot note on this crop.
        const level = panel.querySelector('.shop-level');
        level.textContent = level.textContent.split(' · ')[0];
        const installed = panel.querySelector('.shop-message').textContent === 'Installed.';
        if (installed !== part.disabled || (!installed && !events[next])) throw Error('Upgrade did not reach its top tier');
        const confirm = installed ? panel.querySelector('.shop-message') : part;
        if (panel.querySelector('.shop-stats').getBoundingClientRect().bottom > confirm.getBoundingClientRect().top) {
          throw Error('Heavy Shop stat obscured for ' + id);
        }
        if (!installed && events[next][0] - index <= 4) {
          part.style.transform = 'translateY(3px)';
          part.style.filter = 'brightness(1.25)';
        }
        backdrop.src = 'data:image/jpeg;base64,' + image;
        await backdrop.decode();
        return { part: id, installed };
      };
    });
    return {
      close: () => page.close(),
      async frame(index, image, evidence) {
        evidence.shop = await page.evaluate(i => window.shopFrame(i), [index, image]);
        if (errors.length) throw errors[0];
        return page.screenshot({ type: 'jpeg', quality: 98 });
      },
    };
  } catch (error) {
    await page.close();
    throw error;
  }
}
