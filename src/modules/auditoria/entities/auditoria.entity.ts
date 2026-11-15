import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('auditoria')
export class Auditoria {
  @PrimaryGeneratedColumn('identity', { type: 'bigint', name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id', nullable: true })
  escolaId!: string | null;

  @Column({ type: 'uuid', name: 'utilizador_id', nullable: true })
  utilizadorId!: string | null;

  @Column({ type: 'varchar', name: 'acao', length: 80 })
  acao!: string;

  @Column({ type: 'varchar', name: 'entidade', length: 60, nullable: true })
  entidade!: string | null;

  @Column({ type: 'varchar', name: 'entidade_id', length: 64, nullable: true })
  entidadeId!: string | null;

  @Column({ type: 'jsonb', name: 'dados_antes', nullable: true })
  dadosAntes!: Record<string, unknown> | null;

  @Column({ type: 'jsonb', name: 'dados_depois', nullable: true })
  dadosDepois!: Record<string, unknown> | null;

  @Column({ type: 'varchar', name: 'ip', length: 64, nullable: true })
  ip!: string | null;

  @Column({ type: 'varchar', name: 'user_agent', length: 300, nullable: true })
  userAgent!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'utilizador_id' })
  utilizador?: Utilizador;
}
