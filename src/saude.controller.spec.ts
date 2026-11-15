import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SaudeController } from './saude.controller';

describe('SaudeController', () => {
  it('confirma a ligação à base de dados', async () => {
    const query = jest.fn().mockResolvedValue([{ one: 1 }]);
    const controller = new SaudeController({ query } as unknown as DataSource);
    await expect(controller.saude()).resolves.toEqual({
      estado: 'ok',
      baseDados: 'ok',
    });
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('indica indisponibilidade quando a base falha', async () => {
    const controller = new SaudeController({
      query: jest.fn().mockRejectedValue(new Error('falha')),
    } as unknown as DataSource);
    await expect(controller.saude()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
