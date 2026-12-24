export class PlexHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`HTTP ${status}`);
    this.name = 'PlexHttpError';
    this.status = status;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }
}

export class PinExpiredError extends Error {
  constructor() {
    super('Le code PIN a expiré');
    this.name = 'PinExpiredError';
  }
}

export class PinAbortedError extends Error {
  constructor() {
    super('Attente du PIN interrompue');
    this.name = 'PinAbortedError';
  }
}
