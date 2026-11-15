import {
  Entity,
  Column,
  PrimaryColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';

@Entity('serie_documental')
export class SerieDocumental {
  @PrimaryColumn({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @PrimaryColumn({ type: 'varchar', name: 'tipo', length: 12 })
  tipo!: string;

  @PrimaryColumn({ type: 'smallint', name: 'ano' })
  ano!: number;

  @Column({ type: 'varchar', name: 'prefixo', length: 20, nullable: true })
  prefixo!: string | null;

  @Column({ type: 'integer', name: 'ultimo_numero' })
  ultimoNumero!: number;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;
}
