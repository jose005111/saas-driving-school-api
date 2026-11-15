import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('sessao_refresh_token')
export class SessaoRefreshToken {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'utilizador_id' })
  utilizadorId!: string;

  @Column({ type: 'uuid', name: 'familia_id' })
  familiaId!: string;

  @Column({ type: 'varchar', name: 'token_hash', length: 128 })
  tokenHash!: string;

  @Column({ type: 'timestamptz', name: 'expira_em' })
  expiraEm!: Date;

  @Column({ type: 'timestamptz', name: 'revogado_em', nullable: true })
  revogadoEm!: Date | null;

  @Column({ type: 'uuid', name: 'substituido_por', nullable: true })
  substituidoPor!: string | null;

  @Column({ type: 'varchar', name: 'ip', length: 64, nullable: true })
  ip!: string | null;

  @Column({ type: 'varchar', name: 'user_agent', length: 300, nullable: true })
  userAgent!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'utilizador_id' })
  utilizador?: Utilizador;
}
