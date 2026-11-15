import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';

@Entity('tipo_documento')
export class TipoDocumento {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'varchar', name: 'aplica_a', length: 10 })
  aplicaA!: string;

  @Column({ type: 'varchar', name: 'codigo', length: 40 })
  codigo!: string;

  @Column({ type: 'varchar', name: 'nome', length: 120 })
  nome!: string;

  @Column({ type: 'boolean', name: 'obrigatorio' })
  obrigatorio!: boolean;

  @Column({ type: 'boolean', name: 'tem_validade' })
  temValidade!: boolean;

  @Column({ type: 'boolean', name: 'sensivel' })
  sensivel!: boolean;

  @Column({ type: 'boolean', name: 'ativo' })
  ativo!: boolean;

  @Column({ type: 'smallint', name: 'ordem' })
  ordem!: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;
}
