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
import { CategoriaCarta } from '../../formacao/entities/categoria-carta.entity';
import { Curriculo } from '../../formacao/entities/curriculo.entity';
import { Escola } from '../../escolas/entities/escola.entity';
import { Estudante } from '../../estudantes/entities/estudante.entity';
import { Filial } from '../../escolas/entities/filial.entity';
import { Pacote } from '../../formacao/entities/pacote.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('matricula')
export class Matricula {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'uuid', name: 'estudante_id' })
  estudanteId!: string;

  @Column({ type: 'uuid', name: 'categoria_id' })
  categoriaId!: string;

  @Column({ type: 'uuid', name: 'curriculo_id' })
  curriculoId!: string;

  @Column({ type: 'uuid', name: 'pacote_id', nullable: true })
  pacoteId!: string | null;

  @Column({ type: 'varchar', name: 'codigo', length: 30 })
  codigo!: string;

  @Column({ type: 'varchar', name: 'estado', length: 12 })
  estado!: string;

  @Column({ type: 'date', name: 'data_matricula' })
  dataMatricula!: string;

  @Column({ type: 'date', name: 'data_conclusao', nullable: true })
  dataConclusao!: string | null;

  @Column({ type: 'numeric', name: 'preco_acordado', precision: 14, scale: 2 })
  precoAcordado!: string;

  @Column({ type: 'numeric', name: 'desconto', precision: 14, scale: 2 })
  desconto!: string;

  @Column({
    type: 'varchar',
    name: 'desconto_motivo',
    length: 300,
    nullable: true,
  })
  descontoMotivo!: string | null;

  @Column({
    type: 'varchar',
    name: 'motivo_encerramento',
    length: 300,
    nullable: true,
  })
  motivoEncerramento!: string | null;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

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

  @ManyToOne(() => Estudante, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'estudante_id' })
  estudante?: Estudante;

  @ManyToOne(() => CategoriaCarta, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'categoria_id' })
  categoria?: CategoriaCarta;

  @ManyToOne(() => Curriculo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'curriculo_id' })
  curriculo?: Curriculo;

  @ManyToOne(() => Pacote, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'pacote_id' })
  pacote?: Pacote;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
