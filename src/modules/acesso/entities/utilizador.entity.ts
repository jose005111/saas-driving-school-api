import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';

@Entity('utilizador')
export class Utilizador {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id', nullable: true })
  escolaId!: string | null;

  @Column({ type: 'varchar', name: 'tipo', length: 10 })
  tipo!: string;

  @Column({ type: 'varchar', name: 'nome', length: 200 })
  nome!: string;

  @Column({ type: 'citext', name: 'email' })
  email!: string;

  @Column({ type: 'varchar', name: 'telefone', length: 30, nullable: true })
  telefone!: string | null;

  @Column({ type: 'varchar', name: 'senha_hash', length: 255 })
  senhaHash!: string;

  @Column({ type: 'varchar', name: 'foto_key', length: 400, nullable: true })
  fotoKey!: string | null;

  @Column({ type: 'boolean', name: 'ativo' })
  ativo!: boolean;

  @Column({ type: 'boolean', name: 'deve_alterar_senha' })
  deveAlterarSenha!: boolean;

  @Column({ type: 'integer', name: 'perm_version' })
  permVersion!: number;

  @Column({ type: 'timestamptz', name: 'ultimo_login_em', nullable: true })
  ultimoLoginEm!: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @DeleteDateColumn({
    type: 'timestamptz',
    name: 'eliminado_em',
    nullable: true,
  })
  eliminadoEm!: Date | null;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;
}
