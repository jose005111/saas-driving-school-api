import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from './escola.entity';

@Entity('escola_identidade')
export class EscolaIdentidade {
  @PrimaryColumn({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'varchar', name: 'logo_key', length: 400, nullable: true })
  logoKey!: string | null;

  @Column({
    type: 'varchar',
    name: 'logo_escuro_key',
    length: 400,
    nullable: true,
  })
  logoEscuroKey!: string | null;

  @Column({ type: 'varchar', name: 'favicon_key', length: 400, nullable: true })
  faviconKey!: string | null;

  @Column({
    type: 'varchar',
    name: 'assinatura_key',
    length: 400,
    nullable: true,
  })
  assinaturaKey!: string | null;

  @Column({ type: 'varchar', name: 'carimbo_key', length: 400, nullable: true })
  carimboKey!: string | null;

  @Column({ type: 'varchar', name: 'cor_primaria', length: 7 })
  corPrimaria!: string;

  @Column({
    type: 'varchar',
    name: 'cor_secundaria',
    length: 7,
    nullable: true,
  })
  corSecundaria!: string | null;

  @Column({ type: 'varchar', name: 'cor_destaque', length: 7, nullable: true })
  corDestaque!: string | null;

  @Column({ type: 'varchar', name: 'tema_padrao', length: 10 })
  temaPadrao!: string;

  @Column({ type: 'varchar', name: 'fonte', length: 60 })
  fonte!: string;

  @Column({ type: 'text', name: 'cabecalho_documentos', nullable: true })
  cabecalhoDocumentos!: string | null;

  @Column({ type: 'text', name: 'rodape_documentos', nullable: true })
  rodapeDocumentos!: string | null;

  @Column({ type: 'varchar', name: 'moeda', length: 3 })
  moeda!: string;

  @Column({ type: 'varchar', name: 'fuso_horario', length: 60 })
  fusoHorario!: string;

  @Column({ type: 'varchar', name: 'idioma', length: 10 })
  idioma!: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;
}
