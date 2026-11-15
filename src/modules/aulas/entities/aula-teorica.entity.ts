import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CurriculoModulo } from '../../formacao/entities/curriculo-modulo.entity';
import { Escola } from '../../escolas/entities/escola.entity';
import { Instrutor } from '../../pessoal/entities/instrutor.entity';
import { Turma } from '../../turmas/entities/turma.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('aula_teorica')
export class AulaTeorica {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'turma_id' })
  turmaId!: string;

  @Column({ type: 'uuid', name: 'instrutor_id' })
  instrutorId!: string;

  @Column({ type: 'uuid', name: 'modulo_id', nullable: true })
  moduloId!: string | null;

  @Column({ type: 'date', name: 'data' })
  data!: string;

  @Column({ type: 'time', name: 'hora_inicio' })
  horaInicio!: string;

  @Column({ type: 'time', name: 'hora_fim' })
  horaFim!: string;

  @Column({ type: 'varchar', name: 'tema', length: 200, nullable: true })
  tema!: string | null;

  @Column({ type: 'varchar', name: 'sala', length: 100, nullable: true })
  sala!: string | null;

  @Column({ type: 'varchar', name: 'estado', length: 10 })
  estado!: string;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Turma, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'turma_id' })
  turma?: Turma;

  @ManyToOne(() => Instrutor, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'instrutor_id' })
  instrutor?: Instrutor;

  @ManyToOne(() => CurriculoModulo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'modulo_id' })
  modulo?: CurriculoModulo;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
