// Logical pixels, based on a 390 x 844 portrait viewport. Extra window space
// never enlarges a character; smaller windows only constrain it further.
const REFERENCE_WIDTH = 390 * 0.9;
const REFERENCE_HEIGHT = 844 * 0.76;

export function getDialogCharacterSize(width: number, height: number, scale: number, aspectRatio?: number) {
  const ratio = aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0
    ? aspectRatio : REFERENCE_WIDTH / REFERENCE_HEIGHT;
  const maximumWidth = Math.min(REFERENCE_WIDTH, Math.max(0, width) * 0.9) * scale;
  const maximumHeight = Math.min(REFERENCE_HEIGHT, Math.max(0, height) * 0.76) * scale;
  const characterWidth = Math.min(maximumWidth, maximumHeight * ratio);
  return { width: characterWidth, height: characterWidth / ratio };
}
