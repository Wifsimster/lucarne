import type { MediaFacts, ProbeResult, RefusalReason } from '@lucarne/plex';
import { MAX_DIRECT_BITRATE_KBPS, redact } from '@lucarne/plex';
import { copy } from '../../copy';
import { codecName, qualityLabel } from '../../format';

export const FIRST_FRAME_TIMEOUT_MS = 20000;

export type PlaybackFailure =
  | { kind: 'refused'; reason: RefusalReason; facts: MediaFacts | null }
  | { kind: 'http'; probe: Extract<ProbeResult, { ok: false }> }
  | { kind: 'timeout'; stage: string }
  | { kind: 'device'; code: number | null; message: string }
  | { kind: 'player'; code: number | null; message: string }
  | { kind: 'load' };

export interface FailureView {
  title: string;
  lines: string[];
}

const UNKNOWN = 'inconnu';

const named = (codec: string | undefined): string => (codec && codec !== UNKNOWN ? codecName(codec) : UNKNOWN);

function refusalLine(reason: RefusalReason, facts: MediaFacts | null): string {
  const f = copy.player.failure;
  switch (reason) {
    case 'container':
      return f.container(named(facts?.container));
    case 'video':
      return f.video(named(facts?.video));
    case 'audio':
      return f.audio(named(facts?.audio));
    case 'hdr':
      return f.hdr;
    case 'bitrate':
      return f.bitrate(facts?.bitrateKbps ?? 0, MAX_DIRECT_BITRATE_KBPS);
    default:
      return f.noFile;
  }
}

export function describeFailure(failure: PlaybackFailure): FailureView {
  const f = copy.player.failure;
  switch (failure.kind) {
    case 'refused': {
      const lines = [refusalLine(failure.reason, failure.facts)];
      if (failure.facts) {
        const { container, video, audio, resolution } = failure.facts;
        lines.push(f.file(qualityLabel(resolution) ?? resolution, named(video), named(audio), named(container)));
      }
      return { title: f.notYet, lines };
    }
    case 'http':
      return {
        title: f.server,
        lines: [
          failure.probe.status === null ? f.network(redact(failure.probe.message)) : f.http(failure.probe.status),
        ],
      };
    case 'timeout':
      return { title: f.timeout, lines: [f.noFrame(FIRST_FRAME_TIMEOUT_MS / 1000, failure.stage)] };
    case 'device':
      return { title: f.refusedByDevice, lines: [f.playerError(failure.code, redact(failure.message))] };
    case 'player':
      return { title: f.refusedByPlayer, lines: [f.playerError(failure.code, redact(failure.message))] };
    default:
      return { title: f.load, lines: [f.loadDetail] };
  }
}

export interface FirstFrameWatchdog {
  arm(): void;
  clear(): void;
}

export function createFirstFrameWatchdog(
  onTimeout: () => void,
  timeoutMs: number = FIRST_FRAME_TIMEOUT_MS,
): FirstFrameWatchdog {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    arm() {
      clear();
      timer = setTimeout(() => {
        timer = null;
        onTimeout();
      }, timeoutMs);
    },
    clear,
  };
}
