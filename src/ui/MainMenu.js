import { screen, button, heading } from './dom.js';
import { CHAPTERS } from '../story/Chapters.js';

export class MainMenu {
  constructor(game) {
    this.game = game;
    this.el = screen(game.ui, 'menu');
  }

  render(className, ...nodes) {
    this.el.className = `screen ${className}`;
    this.el.replaceChildren(...nodes);
    this.el.hidden = false;
    this.el.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  hide() {
    this.el.hidden = true;
  }

  showLoading() {
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.innerHTML = '<i></i>';
    const label = heading('p', '', 'muted');
    this.render('solid', heading('h1', 'TENEBRIS'), bar, label);
    return (ratio, text) => {
      bar.firstChild.style.transform = `scaleX(${ratio})`;
      label.textContent = text;
    };
  }

  show() {
    const { save } = this.game;
    const nav = document.createElement('nav');
    nav.append(
      button('New Game', () => this.newGame()),
      button('Continue', () => this.game.start(save.data.run), !save.data.run),
      button('Chapter Select', () => this.showChapters()),
      button('Settings', () => this.showSettings()),
      button('Credits', () => this.showCredits()),
    );
    this.render(
      'menu',
      heading('h1', 'TENEBRIS'),
      heading('p', 'Some places are abandoned. Others are waiting.', 'tagline'),
      nav,
    );
  }

  newGame() {
    if (!this.game.save.data.run) return this.game.start();
    const nav = document.createElement('nav');
    nav.append(button('Start over', () => this.game.start()), button('Back', () => this.show()));
    this.render('menu', heading('h2', 'Erase your current progress?'), nav);
  }

  showChapters() {
    const nav = document.createElement('nav');
    for (const c of CHAPTERS) {
      const unlocked = c.n <= this.game.save.data.unlocked;
      const note = !unlocked ? ' (locked)' : c.playable ? '' : ' (in development)';
      nav.append(button(`${c.n}. ${c.title}${note}`, () => this.newGame(), !unlocked || !c.playable));
    }
    nav.append(button('Back', () => this.show()));
    this.render('menu', heading('h2', 'Chapters'), nav);
  }

  showSettings() {
    this.render('menu', heading('h2', 'Settings'), this.game.settings.panel(), button('Back', () => this.show()));
  }

  showCredits() {
    this.render(
      'menu',
      heading('h2', 'Credits'),
      heading('p', 'TENEBRIS, built with Three.js and Vite.'),
      heading('p', 'Cinzel and Cormorant Garamond fonts (SIL Open Font License).'),
      heading('p', 'Textures and sound are generated in code.'),
      button('Back', () => this.show()),
    );
  }

  showDeath() {
    this.render(
      'death',
      heading('h2', 'It heard you'),
      heading('p', 'It cannot see. Stay low, stay quiet, shut the doors behind you.', 'tagline'),
      button('Try again', () => this.game.start(this.game.save.data.run)),
      button('Return to menu', () => this.game.toMenu()),
    );
  }

  showChapterComplete() {
    this.render(
      'solid',
      heading('p', 'End of Chapter 1', 'muted'),
      heading('h2', 'The Arrival'),
      heading('p', 'Behind you, the gate is already shut.', 'tagline'),
      button('Return to menu', () => this.game.toMenu()),
    );
  }
}
