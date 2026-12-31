# TENEBRIS Blender asset pipeline

TENEBRIS uses Blender-authored GLB models for its main environment and character assets. The game loads these files locally through Three.js. If an asset has not been generated yet, the existing procedural fallback remains available.

## Generate the asset pack

1. Install a current stable Blender release and make sure the `blender` command is available in your terminal.
2. From the TENEBRIS repository root, run:

```bash
npm run assets:blender
```

On Windows, use:

```powershell
npm.cmd run assets:blender
```

The build writes the following files to `public/assets/models/`:

- `house.glb` and `chapel.glb` — stone-and-timber buildings, interior surfaces, roof structures, stained glass and the bell tower.
- `tree.glb` — detailed trunk, roots, branches and canopy.
- `table.glb`, `chair.glb`, `bed.glb`, `wardrobe.glb`, `chest.glb`, `shelf.glb` — reusable furniture.
- `crate.glb`, `barrel.glb`, `cart.glb`, `well.glb`, `scarecrow.glb`, `rock.glb` — village props.
- `fence_panel.glb`, `gravestone.glb`, `woodpile.glb`, `hay_bale.glb`, `lamp_post.glb` — cemetery and roadside details.
- `watcher.glb` — original rigged creature with Idle, Stalk, Sprint, Listen, Search and Attack actions.
- `radio.glb` — detailed vintage tabletop radio with its speaker grille, tuning scale, knobs and casing.

The script reuses the repository's local PBR texture maps when available. The runtime remains offline-capable after the GLBs are generated. Grass, wind-reactive leaves, rain, puddles and other live simulations remain runtime systems because they need per-frame interaction and shader updates.

## Asset references and licensing

The visual direction uses historical rural stone-and-timber architecture as reference, not copied game assets:

- [Historic England — timber-framed village cottages, 1870](https://historicengland.org.uk/images-books/photos/item/HT00947)
- [Historic England — stone cottages and thatched roofs, 1900](https://historicengland.org.uk/images-books/photos/item/HT00338)
- [Traditional Buildings in Ireland — historic stone-building reference guide](https://www.buildingsofireland.ie/app/uploads/2024/07/Traditional-Buildings-in-Ireland-Home-Owners-Handbook-2004-1.pdf)
- [Poly Haven — CC0 asset license](https://polyhaven.com/license)
- [Blender manual — glTF 2.0 export](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html)

Poly Haven assets are CC0. The current build script primarily creates original geometry and uses the project's local PBR maps; it does not silently download third-party models. Any future external model or texture must be checked for its individual license before being added.

## Important

The Blender script must be run locally to generate binary GLB files. GitHub source updates alone do not generate those files. After generation, commit the new `public/assets/models/*.glb` files to the repository so Vite can serve them.
