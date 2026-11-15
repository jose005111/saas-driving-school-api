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

@Entity('estudante')
export class Estudante {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'integer', name: 'numero' })
  numero!: number;

  @Column({ type: 'varchar', name: 'nome_completo', length: 200 })
  nomeCompleto!: string;

  @Column({ type: 'date', name: 'data_nascimento', nullable: true })
  dataNascimento!: string | null;

  @Column({ type: 'varchar', name: 'genero', length: 1, nullable: true })
  genero!: string | null;

  @Column({ type: 'varchar', name: 'estado_civil', length: 15, nullable: true })
  estadoCivil!: string | null;

  @Column({ type: 'varchar', name: 'nacionalidade', length: 60 })
  nacionalidade!: string;

  @Column({
    type: 'varchar',
    name: 'naturalidade',
    length: 100,
    nullable: true,
  })
  naturalidade!: string | null;

  @Column({ type: 'varchar', name: 'doc_tipo', length: 20 })
  docTipo!: string;

  @Column({ type: 'varchar', name: 'doc_numero', length: 40 })
  docNumero!: string;

  @Column({ type: 'date', name: 'doc_validade', nullable: true })
  docValidade!: string | null;

  @Column({ type: 'varchar', name: 'nif', length: 30, nullable: true })
  nif!: string | null;

  @Column({ type: 'citext', name: 'email', nullable: true })
  email!: string | null;

  @Column({ type: 'varchar', name: 'telefone', length: 30, nullable: true })
  telefone!: string | null;

  @Column({
    type: 'varchar',
    name: 'telefone_alternativo',
    length: 30,
    nullable: true,
  })
  telefoneAlternativo!: string | null;

  @Column({ type: 'varchar', name: 'endereco', length: 300, nullable: true })
  endereco!: string | null;

  @Column({ type: 'varchar', name: 'provincia', length: 80, nullable: true })
  provincia!: string | null;

  @Column({ type: 'varchar', name: 'municipio', length: 80, nullable: true })
  municipio!: string | null;

  @Column({ type: 'varchar', name: 'bairro', length: 100, nullable: true })
  bairro!: string | null;

  @Column({ type: 'varchar', name: 'nome_pai', length: 200, nullable: true })
  nomePai!: string | null;

  @Column({ type: 'varchar', name: 'nome_mae', length: 200, nullable: true })
  nomeMae!: string | null;

  @Column({
    type: 'varchar',
    name: 'contacto_emergencia_nome',
    length: 200,
    nullable: true,
  })
  contactoEmergenciaNome!: string | null;

  @Column({
    type: 'varchar',
    name: 'contacto_emergencia_telefone',
    length: 30,
    nullable: true,
  })
  contactoEmergenciaTelefone!: string | null;

  @Column({ type: 'varchar', name: 'foto_key', length: 400, nullable: true })
  fotoKey!: string | null;

  @Column({ type: 'varchar', name: 'estado', length: 12 })
  estado!: string;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

  @Column({ type: 'uuid', name: 'utilizador_id', nullable: true })
  utilizadorId!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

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

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
