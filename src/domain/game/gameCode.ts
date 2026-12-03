const GAME_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createGameCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    const index = Math.floor(random() * GAME_CODE_ALPHABET.length);
    code += GAME_CODE_ALPHABET[index];
  }
  return code;
}

export function buildJoinPath(gameCode: string): string {
  return `/player?code=${encodeURIComponent(gameCode)}`;
}

export function buildJoinUrl(origin: string, gameCode: string): string {
  return `${origin.replace(/\/$/, "")}${buildJoinPath(gameCode)}`;
}
