import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Estudante } from '../../estudantes/entities/estudante.entity';
import { Filial } from '../../escolas/entities/filial.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('pagamento')
export class Pagamento {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'uuid', name: 'estudante_id' })
  estudanteId!: string;

  @Column({ type: 'varchar', name: 'numero', length: 30 })
  numero!: string;

  @Column({ type: 'numeric', name: 'valor_total', precision: 14, scale: 2 })
  valorTotal!: string;

  @Column({ type: 'varchar', name: 'metodo', length: 20 })
  metodo!: string;

  @Column({
    type: 'varchar',
    name: 'referencia_externa',
    length: 100,
    nullable: true,
  })
  referenciaExterna!: string | null;

  @Column({ type: 'timestamptz', name: 'data_pagamento' })
  dataPagamento!: Date;

  @Column({
    type: 'varchar',
    name: 'comprovativo_key',
    length: 400,
    nullable: true,
  })
  comprovativoKey!: string | null;

  @Column({ type: 'varchar', name: 'estado', length: 10 })
  estado!: string;

  @Column({ type: 'uuid', name: 'recebido_por', nullable: true })
  recebidoPor!: string | null;

  @Column({ type: 'timestamptz', name: 'anulado_em', nullable: true })
  anuladoEm!: Date | null;

  @Column({ type: 'uuid', name: 'anulado_por', nullable: true })
  anuladoPor!: string | null;

  @Column({
    type: 'varchar',
    name: 'motivo_anulacao',
    length: 300,
    nullable: true,
  })
  motivoAnulacao!: string | null;

  @Column({
    type: 'varchar',
    name: 'idempotency_key',
    length: 80,
    nullable: true,
  })
  idempotencyKey!: string | null;

  @Column({ type: 'varchar', name: 'observacoes', length: 400, nullable: true })
  observacoes!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Filial, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'filial_id' })
  filial?: Filial;

  @ManyToOne(() => Estudante, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'estudante_id' })
  estudante?: Estudante;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'recebido_por' })
  recebido?: Utilizador;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'anulado_por' })
  anulado?: Utilizador;
}
