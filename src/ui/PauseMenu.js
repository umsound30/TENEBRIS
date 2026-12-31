import { screen, button, heading } from './dom.js';

export class PauseMenu {
  constructor(game) {
    this.game = game;
    this.el = screen(game.ui, 'pause');
  }

  show() {
    const nav = document.createElement('nav');
    nav.append(
      button('Resume', () => this.game.resume()),
      button('Settings', () => this.showSettings()),
      button('Save and quit to menu', () => {
        this.game.persist();
        this.game.toMenu();
      }),
    );
    this.el.replaceChildren(heading('h2', 'Paused'), nav);
    this.el.hidden = false;
  }

  showSettings() {
    this.el.replaceChildren(heading('h2', 'Settings'), this.game.settings.panel(), button('Back', () => this.show()));
  }

  hide() {
    this.el.hidden = true;
  }
}
