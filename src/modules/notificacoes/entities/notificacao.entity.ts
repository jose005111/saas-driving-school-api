import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Estudante } from '../../estudantes/entities/estudante.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('notificacao')
export class Notificacao {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'utilizador_id', nullable: true })
  utilizadorId!: string | null;

  @Column({ type: 'uuid', name: 'estudante_id', nullable: true })
  estudanteId!: string | null;

  @Column({ type: 'varchar', name: 'canal', length: 10 })
  canal!: string;

  @Column({ type: 'varchar', name: 'assunto', length: 200, nullable: true })
  assunto!: string | null;

  @Column({ type: 'text', name: 'mensagem' })
  mensagem!: string;

  @Column({ type: 'varchar', name: 'estado', length: 10 })
  estado!: string;

  @Column({ type: 'timestamptz', name: 'agendada_para', nullable: true })
  agendadaPara!: Date | null;

  @Column({ type: 'timestamptz', name: 'enviada_em', nullable: true })
  enviadaEm!: Date | null;

  @Column({ type: 'timestamptz', name: 'lida_em', nullable: true })
  lidaEm!: Date | null;

  @Column({ type: 'varchar', name: 'erro', length: 500, nullable: true })
  erro!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'utilizador_id' })
  utilizador?: Utilizador;

  @ManyToOne(() => Estudante, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'estudante_id' })
  estudante?: Estudante;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
