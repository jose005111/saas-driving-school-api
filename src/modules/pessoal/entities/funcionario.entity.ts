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
import { Filial } from '../../escolas/entities/filial.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('funcionario')
export class Funcionario {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'uuid', name: 'utilizador_id', nullable: true })
  utilizadorId!: string | null;

  @Column({ type: 'varchar', name: 'nome_completo', length: 200 })
  nomeCompleto!: string;

  @Column({ type: 'varchar', name: 'foto_key', length: 400, nullable: true })
  fotoKey!: string | null;

  @Column({ type: 'varchar', name: 'cargo', length: 100, nullable: true })
  cargo!: string | null;

  @Column({ type: 'varchar', name: 'doc_tipo', length: 20 })
  docTipo!: string;

  @Column({ type: 'varchar', name: 'doc_numero', length: 40 })
  docNumero!: string;

  @Column({ type: 'varchar', name: 'telefone', length: 30, nullable: true })
  telefone!: string | null;

  @Column({ type: 'citext', name: 'email', nullable: true })
  email!: string | null;

  @Column({ type: 'date', name: 'data_admissao', nullable: true })
  dataAdmissao!: string | null;

  @Column({ type: 'boolean', name: 'ativo' })
  ativo!: boolean;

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

  @ManyToOne(() => Filial, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'filial_id' })
  filial?: Filial;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'utilizador_id' })
  utilizador?: Utilizador;
}
