import { ADVANCED_POLICY, DESIGN_POLICY } from './designRegistry.js';
import { designRegistry, sceneAsset } from './experimentalDesigns.js';
import { premiumRegistry } from './premium/packages.js';
import { editionArt } from './editionArt.js';
import { pictureRegistry } from './pictureLayouts.js';

export const registryFor = (policy) => {
  if (policy === ADVANCED_POLICY) return pictureRegistry;
  return policy === DESIGN_POLICY ? designRegistry : premiumRegistry;
};
const monoPicture = Object.freeze({
  ...sceneAsset, id: 'repair-lamp-mono',
  alt: 'Monochrome illustration of a portable repair lamp and its workbench.',
});

export function approvedPicture(policy, asset, layoutVersion) {
  if (asset?.id === sceneAsset.id && asset.version === sceneAsset.version) return sceneAsset;
  if (policy !== DESIGN_POLICY && asset?.id === monoPicture.id && asset.version === monoPicture.version) return monoPicture;
  if ((policy === ADVANCED_POLICY || policy !== DESIGN_POLICY && layoutVersion === 2) && Object.hasOwn(editionArt, asset?.id)
    && asset.version === editionArt[asset.id].version) return editionArt[asset.id];
  return null;
}
