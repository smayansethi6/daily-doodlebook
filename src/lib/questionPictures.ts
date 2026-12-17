// Each statement in the ThinkPhil 365 can have a picture, drawn in one house
// style: etched line work with soft ink wash, one brick-red accent, the scene
// on the right and empty paper on the left for the words. Files live in
// src/assets/questions, named by rotation number (061.jpg for No. 061), and
// their paper is colour-matched to the page (#f3eee4) so they sit on it
// without an edge. Add a file and it is picked up here; a statement without
// one simply shows no picture.

const files = import.meta.glob<string>("../assets/questions/*.jpg", {
  eager: true,
  query: "?url",
  import: "default",
});

const byNumber = new Map<number, string>();
for (const [path, url] of Object.entries(files)) {
  const match = path.match(/(\d+)\.jpg$/);
  if (match) byNumber.set(Number(match[1]), url);
}

/** The picture for a statement's rotation number, if one has been drawn. */
export function questionPicture(rotationPosition: number | null | undefined): string | undefined {
  if (!rotationPosition) return undefined;
  return byNumber.get(rotationPosition);
}
