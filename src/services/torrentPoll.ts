// The open page keeps the torrent list with two kinds of torrent-get.
// "delta" sends ids=recently-active and merges. That answer is only rows
// that changed, so it cannot refill a list a failed poll already cleared.
// "full" replaces the list.

export type TorrentPoll = "skip" | "full" | "delta";

export function nextTorrentPoll(state: {
  loading: boolean;
  hidden: boolean;
  error: string;
  hasServer: boolean;
}): TorrentPoll {
  if (!state.hasServer || state.loading || state.hidden) return "skip";
  if (state.error !== "") return "full";
  return "delta";
}

// A tab that was hidden or asleep missed its deltas. Load every torrent
// when it is shown again.
export function torrentPollOnVisible(state: {
  loading: boolean;
  hasServer: boolean;
}): TorrentPoll {
  if (!state.hasServer || state.loading) return "skip";
  return "full";
}
