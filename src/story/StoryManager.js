import { spatialSound } from '../world/Acoustics.js';

// Chapter 1 logic: what the player knows and what they should do next.
export class StoryManager {
  constructor(game) {
    this.game = game;
    this.flags = {};
  }

  begin(flags) {
    this.flags = { ...flags };
    const { level, dialogue } = this.game;
    if (this.flags.hasKey) level.key.visible = false;
    if (this.flags.gateOpen) level.openGate(true);
    this.objective();
    if (this.flags.recording) level.watcher.wake(6);
    if (!flags) {
      dialogue.push('Investigator', 'Twelve years, Elias. And now you send me a photograph.');
      dialogue.push('Investigator', 'This is the road. Veyr should be just ahead.');
    }
  }

  objective() {
    const f = this.flags;
    let text = 'Follow the road to Veyr';
    if (f.note) text = 'Search the houses for any trace of Elias';
    if (f.recording) text = 'Find the gate key in the house across the road';
    if (f.hasKey) text = f.recording ? 'Unlock the village gate' : 'Find out where Elias went';
    if (f.gateOpen && !f.enteredVeyr) text = 'Enter Veyr';
    if (f.enteredVeyr && !f.reachedChapel) text = 'Follow the bell towards the chapel';
    if (f.reachedChapel) text = 'Chapter complete';
    this.game.hud.objective(text);
  }

  set(flag) {
    this.flags[flag] = true;
    this.objective();
    this.game.persist();
  }

  readNote() {
    const { journal, dialogue } = this.game;
    journal.add('note', 'Note on the signpost',
      'If you have come for me, turn back. If you will not, find my voice first. The house with the open door. E.');
    dialogue.say('Investigator', 'His handwriting. The paper is dry, in this rain.');
    this.set('note');
  }

  playRecording() {
    const { journal, dialogue, audio } = this.game;
    audio.tape();
    dialogue.say('Elias', 'Day nine. The doors were not where I left them this morning.');
    dialogue.push('Elias', 'I have locked the gate. The key is across the road, on the table.');
    dialogue.push('Elias', 'Whatever happens, do not let the bell ring again.');
    dialogue.push('Elias', 'Something walks here. It has no eyes. It hears. Stay low, and shut the doors.');
    journal.add('tape', "Elias's first recording",
      'Day nine. The village moves at night. Elias locked the gate and left the key in the house across the road. The bell must not ring. Something blind hunts here by sound.');
    this.set('recording');
    this.game.hud.toast('It cannot see you. Press C to crouch and stay quiet.', 7000);
    this.game.level.watcher.wake(14);
  }

  takeKey() {
    const { level, inventory, audio, hud, dialogue } = this.game;
    level.key.visible = false;
    inventory.add('gateKey');
    audio.click();
    hud.toast('Brass gate key added to inventory');
    dialogue.say('Investigator', 'Cold. As if it has been outside all night.');
    this.set('hasKey');
  }

  useGate() {
    const { level, inventory, dialogue, audio, flashlight } = this.game;
    if (level.gateOpen) return;
    if (!inventory.has('gateKey')) {
      audio.click();
      dialogue.say('Investigator', 'Locked. The padlock is newer than everything else here.');
      return;
    }
    level.openGate();
    this.game.noise(0, -18, 90);
    const bellSource = spatialSound(0, -62, this.game.player.x, this.game.player.z, this.game.player.yaw, 90);
    audio.bell(bellSource.pan, Math.max(0.18, bellSource.gain));
    flashlight.flicker = 2.5;
    dialogue.say('Investigator', 'That bell. There is no one here to ring it.');
    this.set('gateOpen');
  }

  update() {
    const { level, player, journal, dialogue } = this.game;

    // Crossing the gate is an exploration milestone, not the end of the chapter.
    if (level.gateOpen && !this.flags.enteredVeyr && player.z < -22) {
      journal.add('arrival', 'Inside Veyr', 'The gate opened behind me. The bell came from deeper inside the village.');
      this.flags.enteredVeyr = true;
      this.objective();
      this.game.persist();
      dialogue.say('Investigator', 'The road keeps going. That sound came from the chapel.');
    }

    // The chapel approach is the intended Chapter 1 endpoint. The chapel itself
    // remains a landmark for the next chapter rather than a premature gate trigger.
    if (this.flags.enteredVeyr && !this.flags.reachedChapel && player.z < -51) {
      this.flags.reachedChapel = true;
      journal.add('arrival', 'The chapel', 'The bell tower rises over the village. The entrance is sealed, but something moved behind its upper window.');
      this.objective();
      this.game.persist();
      this.game.completeChapter();
    }
  }
}
