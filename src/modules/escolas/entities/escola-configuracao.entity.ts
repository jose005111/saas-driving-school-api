import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from './escola.entity';

@Entity('escola_configuracao')
export class EscolaConfiguracao {
  @PrimaryColumn({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'smallint', name: 'duracao_aula_pratica_min' })
  duracaoAulaPraticaMin!: number;

  @Column({ type: 'smallint', name: 'duracao_aula_teorica_min' })
  duracaoAulaTeoricaMin!: number;

  @Column({ type: 'smallint', name: 'antecedencia_cancelamento_horas' })
  antecedenciaCancelamentoHoras!: number;

  @Column({ type: 'boolean', name: 'agendar_sem_pagamento_em_dia' })
  agendarSemPagamentoEmDia!: boolean;

  @Column({ type: 'numeric', name: 'nota_maxima', precision: 5, scale: 2 })
  notaMaxima!: string;

  @Column({
    type: 'numeric',
    name: 'nota_minima_aprovacao',
    precision: 5,
    scale: 2,
  })
  notaMinimaAprovacao!: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;
}
