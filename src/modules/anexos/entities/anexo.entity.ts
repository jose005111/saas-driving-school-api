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
import { Estudante } from '../../estudantes/entities/estudante.entity';
import { Instrutor } from '../../pessoal/entities/instrutor.entity';
import { TipoDocumento } from './tipo-documento.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';
import { Veiculo } from '../../frota/entities/veiculo.entity';

@Entity('anexo')
export class Anexo {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'tipo_documento_id' })
  tipoDocumentoId!: string;

  @Column({ type: 'uuid', name: 'estudante_id', nullable: true })
  estudanteId!: string | null;

  @Column({ type: 'uuid', name: 'instrutor_id', nullable: true })
  instrutorId!: string | null;

  @Column({ type: 'uuid', name: 'veiculo_id', nullable: true })
  veiculoId!: string | null;

  @Column({ type: 'varchar', name: 'ficheiro_key', length: 400 })
  ficheiroKey!: string;

  @Column({
    type: 'varchar',
    name: 'nome_original',
    length: 255,
    nullable: true,
  })
  nomeOriginal!: string | null;

  @Column({ type: 'varchar', name: 'mime_type', length: 100, nullable: true })
  mimeType!: string | null;

  @Column({ type: 'bigint', name: 'tamanho_bytes', nullable: true })
  tamanhoBytes!: string | null;

  @Column({ type: 'date', name: 'validade', nullable: true })
  validade!: string | null;

  @Column({ type: 'varchar', name: 'estado', length: 10 })
  estado!: string;

  @Column({ type: 'varchar', name: 'observacao', length: 300, nullable: true })
  observacao!: string | null;

  @Column({ type: 'uuid', name: 'carregado_por', nullable: true })
  carregadoPor!: string | null;

  @Column({ type: 'uuid', name: 'validado_por', nullable: true })
  validadoPor!: string | null;

  @Column({ type: 'timestamptz', name: 'validado_em', nullable: true })
  validadoEm!: Date | null;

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

  @ManyToOne(() => TipoDocumento, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'tipo_documento_id' })
  tipoDocumento?: TipoDocumento;

  @ManyToOne(() => Estudante, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'estudante_id' })
  estudante?: Estudante;

  @ManyToOne(() => Instrutor, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'instrutor_id' })
  instrutor?: Instrutor;

  @ManyToOne(() => Veiculo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'veiculo_id' })
  veiculo?: Veiculo;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'carregado_por' })
  carregado?: Utilizador;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'validado_por' })
  validado?: Utilizador;
}
