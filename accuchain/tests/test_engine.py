# -*- coding: utf-8 -*-
"""引擎自检：python3 -m tests.test_engine"""

import unittest

from engine import agents, chain, policy, profile, shapley


class TestCalc(unittest.TestCase):
    def test_base_25(self):
        c = policy.calc(policy.financials([]))
        self.assertAlmostEqual(c["rate_pct"], 25.0, places=2)
        self.assertFalse(c["qualified"])
        self.assertAlmostEqual(c["gap_pp"], -5.0, places=2)

    def test_self_produced_36(self):
        c = policy.calc(policy.financials(["M1"]))
        self.assertAlmostEqual(c["rate_pct"], 36.36, places=1)
        self.assertTrue(c["qualified"])

    def test_cumulative_31(self):
        c = policy.calc(policy.financials(["M2"]))
        self.assertAlmostEqual(c["rate_pct"], 31.67, places=1)

    def test_process_shift_30(self):
        c = policy.calc(policy.financials(["M3"]))
        self.assertAlmostEqual(c["rate_pct"], 30.43, places=1)


class TestChain(unittest.TestCase):
    def test_search(self):
        res = chain.search()
        self.assertEqual(res["stats"]["combos_total"], 7)
        self.assertEqual(len(res["shown"]), 3)
        self.assertTrue(all(p["calc"]["qualified"] for p in res["shown"]))
        self.assertTrue(res["shown"][0]["recommended"])

    def test_screening(self):
        _, excluded = chain.firm_screening(profile.default())
        ids = {f["id"] for f in excluded}
        self.assertEqual(ids, {"D", "E"})


class TestShapley(unittest.TestCase):
    def test_classic(self):
        alloc = shapley.allocate(["M1"])
        # 分配口径随档案工序与“链主必须入盟”规则演进，这里校验不变量：
        # 总额等于年关税节省，三家分完且链主拿最多，避免把某次快照写成硬编码。
        self.assertAlmostEqual(alloc["total"], 240.0, places=1)
        self.assertAlmostEqual(sum(alloc["phi"].values()), 240.0, places=1)
        self.assertAlmostEqual(sum(alloc["share"].values()), 100.0, places=0)
        self.assertEqual(alloc["players"], ["A", "B", "C"])
        self.assertGreater(alloc["phi"]["A"], alloc["phi"]["B"])
        self.assertGreaterEqual(alloc["phi"]["B"], alloc["phi"]["C"])

    def test_efficiency(self):
        for mid in ("M1", "M2", "M3"):
            alloc = shapley.allocate([mid])
            self.assertAlmostEqual(alloc["total"], 240.0, places=1)


class TestAgents(unittest.TestCase):
    def test_pipeline(self):
        state = agents.run()
        self.assertEqual(len(state["steps"]), 6)
        proofs = [s["proof"] for s in state["steps"]]
        self.assertEqual(len(set(proofs)), 6)
        for prev, cur in zip(state["steps"], state["steps"][1:]):
            self.assertEqual(cur["prev_proof"], prev["proof"])
        self.assertIn("增值率", state["traces"][0]["label"])

    def test_apply_each_plan(self):
        for p in chain.search()["shown"]:
            state = agents.run(p["key"])
            self.assertTrue(state["calc"]["qualified"])
            self.assertEqual(state["plan_key"], p["key"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
